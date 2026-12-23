import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { GmailAccount } from '../src/models/GmailAccount.js';
import { User } from '../src/models/User.js';
import { decryptToken } from '../src/utils/tokenCrypto.js';

const USER_ID = '507f1f77bcf86cd799439011';
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const SEND = 'https://www.googleapis.com/auth/gmail.send';
const H = { 'X-ReachFlow-Client': 'web' };

const answer = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const idToken = (claims) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;
const googleOk = (extra = {}) => ({
  access_token: 'at',
  refresh_token: '1//the-real-refresh-token',
  scope: `openid https://www.googleapis.com/auth/userinfo.email ${SEND}`,
  id_token: idToken({ aud: CLIENT_ID, sub: 'g-1', email: 'me@gmail.com', email_verified: true }),
  ...extra,
});

let stored; // what the fake database holds
let fetchMock;

// A query that can be awaited directly or with .select()
const query = (value) => Object.assign(Promise.resolve(value), { select: async () => value });

beforeEach(() => {
  stored = null;
  const user = User.hydrate({ _id: USER_ID, name: 'Test', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockImplementation(() => Object.assign(Promise.resolve(user), { select: async () => user }));

  jest.spyOn(GmailAccount, 'findOne').mockImplementation(() => query(stored));
  jest.spyOn(GmailAccount, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    stored = GmailAccount.hydrate({ _id: '507f1f77bcf86cd799439aaa', user: filter.user, ...update.$set, connectedAt: update.$set.connectedAt });
    return stored;
  });
  jest.spyOn(GmailAccount, 'updateOne').mockImplementation(async (filter, update) => {
    Object.assign(stored, update.$set);
    return {};
  });
  jest.spyOn(GmailAccount, 'deleteOne').mockImplementation(async () => {
    stored = null;
    return { deletedCount: 1 };
  });

  fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => answer(googleOk()));
});

afterEach(() => jest.restoreAllMocks());

const session = () => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 })}`;
const asUser = (req, extraCookies = []) => req.set('Cookie', [session(), ...extraCookies]);

// An account as saved by a successful connection
async function connectedAccount(overrides = {}) {
  await request(app); // make sure the app is loaded
  const { encryptToken } = await import('../src/utils/tokenCrypto.js');
  stored = GmailAccount.hydrate({
    _id: '507f1f77bcf86cd799439aaa',
    user: USER_ID,
    googleSub: 'g-1',
    email: 'me@gmail.com',
    encryptedRefreshToken: encryptToken('1//the-real-refresh-token', USER_ID),
    scopes: ['openid', SEND],
    status: 'connected',
    connectedAt: new Date('2026-12-14T10:00:00Z'),
    ...overrides,
  });
}

describe('GET /api/gmail', () => {
  it('says canRead: true once the header-only permission was granted', async () => {
    await connectedAccount({ scopes: ['openid', SEND, 'https://www.googleapis.com/auth/gmail.metadata'] });
    const res = await asUser(request(app).get('/api/gmail')).expect(200);
    expect(res.body.data.account).toMatchObject({ canSend: true, canRead: true });
  });

  it('needs a login', async () => {
    await request(app).get('/api/gmail').expect(401);
  });

  it('says nothing is connected yet', async () => {
    const res = await asUser(request(app).get('/api/gmail')).expect(200);
    expect(res.body.data).toEqual({ configured: true, account: null });
  });

  it('shows the connected address and never any token', async () => {
    await connectedAccount();
    const res = await asUser(request(app).get('/api/gmail')).expect(200);

    // This account was connected before Step 33, so it cannot read replies yet
    expect(res.body.data.account).toMatchObject({ email: 'me@gmail.com', status: 'connected', canSend: true, canRead: false });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('refresh');
    expect(text).not.toContain('v1.');
  });
});

describe('POST /api/gmail/connect', () => {
  it('needs the client header', async () => {
    await asUser(request(app).post('/api/gmail/connect')).expect(403);
  });

  it('returns the Google address and sets a private state cookie that matches it', async () => {
    const res = await asUser(request(app).post('/api/gmail/connect').set(H)).expect(200);

    const url = new URL(res.body.data.url);
    const state = url.searchParams.get('state');
    expect(state.length).toBeGreaterThanOrEqual(40);
    // Send, plus header-only reading. Never the permissions that read the text of emails
    expect(url.searchParams.get('scope')).toContain('gmail.metadata');
    expect(url.searchParams.get('scope')).not.toMatch(/readonly|modify|mail\.google\.com|compose/);

    const cookie = res.headers['set-cookie'].find((line) => line.startsWith('rf_gmail_state='));
    expect(cookie).toContain(state);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/api/gmail');
  });
});

describe('GET /api/gmail/callback', () => {
  const callback = (query, cookies = ['rf_gmail_state=good-state']) =>
    asUser(request(app).get('/api/gmail/callback').query(query), cookies);

  it('saves the connection with the refresh token encrypted', async () => {
    const res = await callback({ code: 'c', state: 'good-state' }).expect(302);

    expect(res.headers.location).toBe('/gmail?result=connected');
    expect(stored.email).toBe('me@gmail.com');
    expect(stored.scopes).toContain(SEND);
    expect(stored.encryptedRefreshToken).not.toContain('the-real-refresh-token');
    expect(decryptToken(stored.encryptedRefreshToken, USER_ID)).toBe('1//the-real-refresh-token');
  });

  it('clears the state cookie so it works only once', async () => {
    const res = await callback({ code: 'c', state: 'good-state' });
    expect(res.headers['set-cookie'].join(';')).toMatch(/rf_gmail_state=;/);
  });

  it('rejects a state that does not match, without calling Google', async () => {
    const res = await callback({ code: 'c', state: 'other-state' }).expect(302);

    expect(res.headers.location).toBe('/gmail?result=state');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(stored).toBeNull();
  });

  it('rejects a visit with no state cookie', async () => {
    const res = await callback({ code: 'c', state: 'good-state' }, []).expect(302);
    expect(res.headers.location).toBe('/gmail?result=state');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a missing state', async () => {
    const res = await callback({ code: 'c' }).expect(302);
    expect(res.headers.location).toBe('/gmail?result=state');
  });

  it('handles the user pressing Cancel on Google', async () => {
    const res = await callback({ error: 'access_denied', state: 'good-state' }).expect(302);
    expect(res.headers.location).toBe('/gmail?result=denied');
    expect(stored).toBeNull();
  });

  it('refuses a connection where the send permission was unticked', async () => {
    fetchMock.mockImplementation(async () => answer(googleOk({ scope: 'openid https://www.googleapis.com/auth/userinfo.email' })));

    const res = await callback({ code: 'c', state: 'good-state' }).expect(302);
    expect(res.headers.location).toBe('/gmail?result=scope');
    expect(stored).toBeNull();
  });

  it('refuses a connection without a refresh token', async () => {
    fetchMock.mockImplementation(async () => answer(googleOk({ refresh_token: undefined })));

    const res = await callback({ code: 'c', state: 'good-state' }).expect(302);
    expect(res.headers.location).toBe('/gmail?result=no-refresh');
    expect(stored).toBeNull();
  });

  it('refuses an id_token made for another app', async () => {
    fetchMock.mockImplementation(async () =>
      answer(googleOk({ id_token: idToken({ aud: 'other.apps.googleusercontent.com', sub: '1', email: 'a@b.com', email_verified: true }) }))
    );
    const res = await callback({ code: 'c', state: 'good-state' }).expect(302);
    expect(res.headers.location).toBe('/gmail?result=failed');
    expect(stored).toBeNull();
  });

  it('shows a failure when Google refuses the code', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockImplementation(async () => answer({ error: 'invalid_grant' }, 400));

    const res = await callback({ code: 'used', state: 'good-state' }).expect(302);
    expect(res.headers.location).toBe('/gmail?result=failed');
    log.mockRestore();
  });

  it('sends a logged-out visitor to the Gmail page, not to raw JSON', async () => {
    const res = await request(app).get('/api/gmail/callback').query({ code: 'c', state: 'x' }).expect(302);
    expect(res.headers.location).toBe('/gmail?result=login');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('replaces an older connection on reconnect', async () => {
    await connectedAccount({ email: 'old@gmail.com', status: 'needs-reconnect' });

    await callback({ code: 'c', state: 'good-state' }).expect(302);
    expect(stored.email).toBe('me@gmail.com');
    expect(stored.status).toBe('connected');
  });
});

describe('POST /api/gmail/check', () => {
  it('says there is nothing to check when not connected', async () => {
    await asUser(request(app).post('/api/gmail/check').set(H)).expect(409);
  });

  it('gets an access token without sending any mail', async () => {
    await connectedAccount();
    fetchMock.mockImplementation(async () => answer({ access_token: 'new-at', expires_in: 3599 }));

    const res = await asUser(request(app).post('/api/gmail/check').set(H)).expect(200);

    expect(res.body.message).toContain('me@gmail.com');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://oauth2.googleapis.com/token');
    // The decrypted refresh token was what we sent to Google
    expect(Object.fromEntries(fetchMock.mock.calls[0][1].body).refresh_token).toBe('1//the-real-refresh-token');
    expect(stored.lastCheckedAt).toBeInstanceOf(Date);
    expect(JSON.stringify(res.body)).not.toContain('new-at');
  });

  it('marks the account for reconnecting when Google says access ended', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    await connectedAccount();
    fetchMock.mockImplementation(async () => answer({ error: 'invalid_grant' }, 400));

    const res = await asUser(request(app).post('/api/gmail/check').set(H)).expect(409);

    expect(res.body.message).toContain('Connect Gmail again');
    expect(stored.status).toBe('needs-reconnect');
    log.mockRestore();
  });

  it('does not mark the account when Google is only temporarily down', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    await connectedAccount();
    fetchMock.mockImplementation(async () => answer({ error: 'backend_error' }, 503));

    await asUser(request(app).post('/api/gmail/check').set(H)).expect(502);
    expect(stored.status).toBe('connected');
    log.mockRestore();
  });

  it('refuses an account that already needs reconnecting, without calling Google', async () => {
    await connectedAccount({ status: 'needs-reconnect' });
    await asUser(request(app).post('/api/gmail/check').set(H)).expect(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks to reconnect when the stored token cannot be decrypted', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    await connectedAccount({ encryptedRefreshToken: 'v1.AAAA.AAAA.AAAA' });

    await asUser(request(app).post('/api/gmail/check').set(H)).expect(409);
    expect(stored.status).toBe('needs-reconnect');
    expect(fetchMock).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe('DELETE /api/gmail', () => {
  it('is 404 when nothing is connected', async () => {
    await asUser(request(app).delete('/api/gmail').set(H)).expect(404);
  });

  it('cancels the permission at Google and deletes the saved token', async () => {
    await connectedAccount();
    fetchMock.mockImplementation(async () => answer({}));

    const res = await asUser(request(app).delete('/api/gmail').set(H)).expect(200);

    expect(fetchMock.mock.calls[0][0]).toBe('https://oauth2.googleapis.com/revoke');
    expect(Object.fromEntries(fetchMock.mock.calls[0][1].body)).toEqual({ token: '1//the-real-refresh-token' });
    expect(stored).toBeNull();
    expect(res.body.message).toContain('cancelled at Google');
  });

  it('still deletes our copy when Google cannot be reached, and says so', async () => {
    await connectedAccount();
    fetchMock.mockImplementation(async () => {
      throw new TypeError('fetch failed');
    });

    const res = await asUser(request(app).delete('/api/gmail').set(H)).expect(200);

    expect(stored).toBeNull();
    expect(res.body.message).toContain('Google Account permissions');
  });

  it('needs the client header', async () => {
    await connectedAccount();
    await asUser(request(app).delete('/api/gmail')).expect(403);
    expect(stored).not.toBeNull();
  });
});
