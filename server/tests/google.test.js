import { describe, expect, it, jest } from '@jest/globals';
import { createGoogleClient } from '../src/services/google.service.js';

const config = {
  clientId: 'my-id.apps.googleusercontent.com',
  clientSecret: 'my-secret-value',
  redirectUri: 'http://localhost:5173/api/gmail/callback',
};

const idToken = (claims) =>
  `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;

const answer = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const make = (fetchFn) => createGoogleClient({ ...config, fetchFn });
const sent = (fetchFn) => Object.fromEntries(fetchFn.mock.calls[0][1].body);

describe('building the consent address', () => {
  it('asks for offline access, consent, the state and only the send permission', () => {
    const url = new URL(make(jest.fn()).buildAuthUrl('abc123'));

    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('client_id')).toBe(config.clientId);
    expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('state')).toBe('abc123');
    expect(url.searchParams.get('scope')).toBe('openid email https://www.googleapis.com/auth/gmail.send');
    expect(url.toString()).not.toContain(config.clientSecret);
  });

  it('says Gmail is not set up when the settings are missing', () => {
    const client = createGoogleClient({ clientId: null, clientSecret: null, redirectUri: null });
    expect(client.isConfigured()).toBe(false);
    expect(() => client.buildAuthUrl('s')).toThrow('not set up');
  });
});

describe('exchanging the code', () => {
  it('sends the code with the secret and reads the tokens, scopes and email', async () => {
    const fetchFn = jest.fn(async () =>
      answer({
        access_token: 'at',
        refresh_token: 'rt',
        scope: 'openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/gmail.send',
        id_token: idToken({ aud: config.clientId, sub: '123', email: 'Me@Gmail.com', email_verified: true }),
      })
    );

    const result = await make(fetchFn).exchangeCode('the-code');

    expect(fetchFn.mock.calls[0][0]).toBe('https://oauth2.googleapis.com/token');
    expect(sent(fetchFn)).toMatchObject({
      code: 'the-code',
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
    });
    expect(result.refreshToken).toBe('rt');
    expect(result.scopes).toContain('https://www.googleapis.com/auth/gmail.send');
    expect(result.identity).toEqual({ sub: '123', email: 'me@gmail.com' });
    // The access token is not kept
    expect(JSON.stringify(result)).not.toContain('"at"');
  });

  it.each([
    ['another app', { aud: 'other.apps.googleusercontent.com', sub: '1', email: 'a@b.com', email_verified: true }],
    ['an unverified email', { aud: config.clientId, sub: '1', email: 'a@b.com', email_verified: false }],
    ['no email', { aud: config.clientId, sub: '1', email_verified: true }],
  ])('does not trust an id_token made for %s', async (name, claims) => {
    const fetchFn = jest.fn(async () => answer({ access_token: 'at', refresh_token: 'rt', scope: 'x', id_token: idToken(claims) }));
    expect((await make(fetchFn).exchangeCode('c')).identity).toBeNull();
  });

  it('gives no identity for an id_token that cannot be read', async () => {
    const fetchFn = jest.fn(async () => answer({ access_token: 'at', scope: 'x', id_token: 'garbage' }));
    const result = await make(fetchFn).exchangeCode('c');
    expect(result.identity).toBeNull();
    expect(result.refreshToken).toBeNull();
  });

  it('turns a refusal into a 502 without the secret or code in the logs', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const fetchFn = jest.fn(async () => answer({ error: 'invalid_grant' }, 400));

    await expect(make(fetchFn).exchangeCode('the-code')).rejects.toMatchObject({ status: 502 });

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('invalid_grant');
    expect(logged).not.toContain('the-code');
    expect(logged).not.toContain(config.clientSecret);
    log.mockRestore();
  });

  it('turns a network failure into a 502', async () => {
    const fetchFn = jest.fn(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(make(fetchFn).exchangeCode('c')).rejects.toMatchObject({ status: 502 });
  });
});

describe('refreshing', () => {
  it('returns an access token', async () => {
    const fetchFn = jest.fn(async () => answer({ access_token: 'new-at', expires_in: 3599 }));

    expect(await make(fetchFn).refreshAccessToken('rt')).toEqual({ accessToken: 'new-at', expiresIn: 3599 });
    expect(sent(fetchFn)).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'rt', client_secret: config.clientSecret });
  });

  it('marks a revoked token so the user can be asked to connect again', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const fetchFn = jest.fn(async () => answer({ error: 'invalid_grant' }, 400));

    await expect(make(fetchFn).refreshAccessToken('rt')).rejects.toMatchObject({ status: 409, reason: 'revoked' });
    log.mockRestore();
  });

  it('treats other failures as temporary (502, not revoked)', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const fetchFn = jest.fn(async () => answer({ error: 'temporarily_unavailable' }, 503));

    const error = await make(fetchFn).refreshAccessToken('rt').catch((e) => e);
    expect(error.status).toBe(502);
    expect(error.reason).toBeUndefined();
    log.mockRestore();
  });
});

describe('revoking', () => {
  it('sends the token to Google and says if it was accepted', async () => {
    const fetchFn = jest.fn(async () => answer({}));
    expect(await make(fetchFn).revokeToken('rt')).toBe(true);
    expect(fetchFn.mock.calls[0][0]).toBe('https://oauth2.googleapis.com/revoke');
    expect(sent(fetchFn)).toEqual({ token: 'rt' });
  });

  it('returns false instead of failing when Google cannot be reached', async () => {
    const fetchFn = jest.fn(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await make(fetchFn).revokeToken('rt')).toBe(false);
  });
});