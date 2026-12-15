import { randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

// Addresses from Google's OAuth 2.0 documentation for web server applications
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const TIMEOUT_MS = 15_000;
const SEND_TIMEOUT_MS = 30_000;

// Only these answers mean Gmail clearly refused the email, so it was NOT sent.
// Anything else (timeouts, 5xx, odd answers) might have been sent: see sendMessage
const REFUSED_STATUSES = [400, 401, 403, 404, 413, 429];

// "openid email" tells us which Gmail address was connected.
// gmail.send is the ONLY Gmail permission asked for: it can send mail, not read it
export const SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export const SCOPES = ['openid', 'email', SEND_SCOPE];

// A random value that ties the answer from Google to the person who started it
export const newState = () => randomBytes(32).toString('base64url');

// Reads the email address out of the id_token Google sent us.
// The token came straight from Google's token address over HTTPS, so Google's
// documentation says its signature does not need checking. We still check who it is for
function readIdentity(idToken, clientId) {
  try {
    const payload = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'));
    if (payload.aud !== clientId || !payload.sub || !payload.email || payload.email_verified !== true) {
      return null;
    }
    return { sub: payload.sub, email: String(payload.email).toLowerCase() };
  } catch {
    return null;
  }
}

// Builds the Google client. The pieces are passed in so tests can replace them
export function createGoogleClient({
  clientId = env.googleClientId,
  clientSecret = env.googleClientSecret,
  redirectUri = env.googleRedirectUri,
  fetchFn = (...args) => fetch(...args),
} = {}) {
  const isConfigured = () => Boolean(clientId && clientSecret && redirectUri);

  function requireConfigured() {
    if (!isConfigured()) throw new AppError(503, 'Gmail is not set up on this server');
  }

  // Sends one form to Google. The secret and the codes are never logged
  async function post(url, form) {
    let response;
    try {
      response = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(form),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new AppError(502, 'Could not reach Google. Try again');
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      // Some answers (such as a successful revoke) may have no JSON body
    }
    return { ok: response.ok, status: response.status, data };
  }

  // The address the user is sent to, to allow ReachFlow to send mail
  function buildAuthUrl(state) {
    requireConfigured();
    const url = new URL(AUTH_URL);
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPES.join(' '),
      access_type: 'offline', // we need a refresh token to send later
      prompt: 'consent', // ask again, so Google always sends a refresh token
      state,
    }).toString();
    return url.toString();
  }

  // Trades the one-time code for tokens
  async function exchangeCode(code) {
    requireConfigured();
    const { ok, status, data } = await post(TOKEN_URL, {
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    if (!ok || !data?.access_token) {
      // Log Google's short error name, never the code or the secret
      console.error(`[google] code exchange failed, status ${status} ${String(data?.error ?? '').slice(0, 60)}`);
      throw new AppError(502, 'Google did not accept the connection. Try again');
    }

    return {
      refreshToken: data.refresh_token ?? null,
      scopes: String(data.scope ?? '').split(' ').filter(Boolean),
      identity: data.id_token ? readIdentity(data.id_token, clientId) : null,
    };
  }

  // Gets a short-lived access token. error.reason === 'revoked' means the user must connect again
  async function refreshAccessToken(refreshToken) {
    requireConfigured();
    const { ok, status, data } = await post(TOKEN_URL, {
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });

    if (!ok || !data?.access_token) {
      console.error(`[google] refresh failed, status ${status} ${String(data?.error ?? '').slice(0, 60)}`);
      // invalid_grant: the user revoked access, the token expired, or the password changed
      if (data?.error === 'invalid_grant') {
        throw Object.assign(new AppError(409, 'Gmail access ended. Connect Gmail again'), { reason: 'revoked' });
      }
      throw new AppError(502, 'Could not get permission from Google. Try again');
    }

    return { accessToken: data.access_token, expiresIn: data.expires_in };
  }

  // Tells Google to cancel the permission. Returns true if Google accepted
  async function revokeToken(token) {
    try {
      const { ok } = await post(REVOKE_URL, { token });
      return ok;
    } catch {
      return false;
    }
  }

  // Sends one email (raw = the whole message, base64url). Never throws for Gmail's answer.
  // It returns one of three results, and the difference is important:
  //   { outcome: 'sent', id, threadId }        Gmail accepted it
  //   { outcome: 'rejected', status, reason }  Gmail refused it clearly: NOT sent
  //   { outcome: 'unknown', reason }           we cannot tell: it MAY have been sent
  // A timeout is NOT a failure: Gmail may have accepted the email before we gave up
  async function sendMessage(accessToken, raw) {
    requireConfigured();

    let response;
    try {
      response = await fetchFn(SEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
    } catch (error) {
      // The request may have reached Gmail before the connection broke
      return { outcome: 'unknown', reason: error?.name === 'TimeoutError' ? 'timeout' : 'network error' };
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      // handled below
    }

    if (response.ok) {
      return data?.id
        ? { outcome: 'sent', id: data.id, threadId: data.threadId ?? null }
        : { outcome: 'unknown', reason: 'success answer without a message id' };
    }

    // Google's short reason such as "rateLimitExceeded". Never the message or the tokens
    const reason = String(data?.error?.errors?.[0]?.reason ?? data?.error?.status ?? `HTTP ${response.status}`).slice(0, 60);
    console.error(`[google] send answered ${response.status} ${reason}`);

    return REFUSED_STATUSES.includes(response.status)
      ? { outcome: 'rejected', status: response.status, reason }
      : { outcome: 'unknown', reason: `HTTP ${response.status}` };
  }

  return { isConfigured, buildAuthUrl, exchangeCode, refreshAccessToken, revokeToken, sendMessage };
}

// The client the app uses, built from server/.env
const client = createGoogleClient();

export const isGoogleConfigured = client.isConfigured;
export const buildAuthUrl = client.buildAuthUrl;
export const exchangeCode = client.exchangeCode;
export const refreshAccessToken = client.refreshAccessToken;
export const revokeToken = client.revokeToken;
export const sendMessage = client.sendMessage;