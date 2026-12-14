import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { SEND_SCOPE, buildAuthUrl, exchangeCode, newState } from '../services/google.service.js';
import { checkConnection, disconnectGmail, getGmailStatus, saveConnection } from '../services/gmail.service.js';

const STATE_COOKIE = 'rf_gmail_state';
const stateCookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it
  sameSite: 'lax', // sent when Google sends the user back to us
  secure: env.isProduction,
  path: '/api/gmail',
};

export async function getStatus(req, res) {
  res.json({ success: true, data: await getGmailStatus(req.user.id) });
}

// Starts the connection. The browser is then sent to Google's consent page
export async function startConnect(req, res) {
  const state = newState();
  const url = buildAuthUrl(state); // 503 if Gmail is not set up

  res.cookie(STATE_COOKIE, state, { ...stateCookieOptions, maxAge: 10 * 60 * 1000 });
  res.json({ success: true, data: { url } });
}

const same = (a, b) => {
  const left = Buffer.from(String(a ?? ''));
  const right = Buffer.from(String(b ?? ''));
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
};

// Google sends the user's browser back here. This is a normal page visit, so every
// outcome ends in a redirect to the Gmail page with a short result code
export async function finishConnect(req, res) {
  const expectedState = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, stateCookieOptions); // a state works only once

  const done = (result) => res.redirect(`/gmail?result=${result}`);
  const { code, state, error } = req.query;

  if (!same(state, expectedState)) return done('state'); // not started by this browser
  if (error) return done('denied');
  if (typeof code !== 'string' || !code) return done('failed');

  let tokens;
  try {
    tokens = await exchangeCode(code);
  } catch {
    return done('failed');
  }

  // The user may untick the permission on Google's page
  if (!tokens.scopes.includes(SEND_SCOPE)) return done('scope');
  if (!tokens.identity) return done('failed');
  // Without a refresh token we could not send later
  if (!tokens.refreshToken) return done('no-refresh');

  try {
    await saveConnection(req.user.id, tokens);
  } catch (saveError) {
    console.error('[gmail] could not save the connection', saveError.name);
    return done('failed');
  }
  done('connected');
}

export async function check(req, res) {
  const { email } = await checkConnection(req.user.id);
  res.json({ success: true, message: `Gmail connection works (${email})` });
}

export async function disconnect(req, res) {
  const { revoked } = await disconnectGmail(req.user.id);
  res.json({
    success: true,
    message: revoked
      ? 'Gmail disconnected and access cancelled at Google'
      : 'Gmail disconnected. Google could not be told, so also remove ReachFlow in your Google Account permissions',
  });
}