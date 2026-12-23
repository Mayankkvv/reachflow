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
  it('asks for offline access, consent, the state, the send permission and the header-only read permission', () => {
    const url = new URL(make(jest.fn()).buildAuthUrl('abc123'));

    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('client_id')).toBe(config.clientId);
    expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('state')).toBe('abc123');
    expect(url.searchParams.get('scope')).toBe(
      'openid email https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.metadata'
    );
    // Never the permissions that can read the text of emails
    expect(url.searchParams.get('scope')).not.toMatch(/readonly|modify|mail\.google\.com|compose/);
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

describe('sending one message', () => {
  const RAW = 'RAW-MIME-IN-BASE64URL';

  it('posts the raw message with the access token and reports the ids', async () => {
    const fetchFn = jest.fn(async () => answer({ id: 'm1', threadId: 't1' }));

    const result = await make(fetchFn).sendMessage('access-123', RAW);

    expect(result).toEqual({ outcome: 'sent', id: 'm1', threadId: 't1' });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer access-123');
    expect(JSON.parse(init.body)).toEqual({ raw: RAW });
  });

  it.each([400, 401, 403, 404, 413, 429])('treats %i as a clear refusal (not sent)', async (status) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const fetchFn = jest.fn(async () => answer({ error: { errors: [{ reason: 'someReason' }] } }, status));

    const result = await make(fetchFn).sendMessage('at', RAW);

    expect(result).toEqual({ outcome: 'rejected', status, reason: 'someReason' });
    error.mockRestore();
  });

  it.each([500, 502, 503, 504])('treats %i as UNKNOWN, because Gmail may have sent it', async (status) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const result = await make(jest.fn(async () => answer({}, status))).sendMessage('at', RAW);
    expect(result.outcome).toBe('unknown');
    error.mockRestore();
  });

  it('treats a network failure as UNKNOWN', async () => {
    const result = await make(jest.fn(async () => { throw new TypeError('fetch failed'); })).sendMessage('at', RAW);
    expect(result).toEqual({ outcome: 'unknown', reason: 'network error' });
  });

  it('treats a timeout as UNKNOWN, never as a failure', async () => {
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    const result = await make(jest.fn(async () => { throw timeout; })).sendMessage('at', RAW);
    expect(result).toEqual({ outcome: 'unknown', reason: 'timeout' });
  });

  it('treats a success answer without a message id as UNKNOWN', async () => {
    expect((await make(jest.fn(async () => answer({}))).sendMessage('at', RAW)).outcome).toBe('unknown');
    expect((await make(jest.fn(async () => new Response('not json', { status: 200 }))).sendMessage('at', RAW)).outcome).toBe('unknown');
  });

  it('never logs the token or the message', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    await make(jest.fn(async () => answer({ error: { errors: [{ reason: 'forbidden' }] } }, 403))).sendMessage('SECRET-ACCESS', RAW);
    expect(JSON.stringify(error.mock.calls)).not.toMatch(/SECRET-ACCESS|RAW-MIME/);
    error.mockRestore();
  });

  it('refuses when Gmail is not set up', async () => {
    const client = createGoogleClient({ clientId: null, clientSecret: null, redirectUri: null });
    await expect(client.sendMessage('at', RAW)).rejects.toThrow('not set up');
  });
});

describe('reading one thread (Step 33)', () => {
  const thread = (extra = {}) => ({
    id: 'th-1',
    messages: [
      {
        id: 'm-1',
        labelIds: ['SENT'],
        internalDate: '1766000000000',
        payload: { headers: [{ name: 'From', value: 'Me <me@gmail.com>' }] },
      },
      {
        id: 'm-2',
        labelIds: ['INBOX'],
        internalDate: '1766003600000',
        payload: { headers: [{ name: 'From', value: 'Asha <asha@example.com>' }, { name: 'Auto-Submitted', value: 'auto-replied' }] },
      },
    ],
    ...extra,
  });

  it('asks for one thread with metadata format and only the listed headers, and reads them lower-case', async () => {
    const fetchFn = jest.fn(async () => answer(thread()));
    const result = await make(fetchFn).getThreadMetadata('at-123', 'th/1');

    const [url, init] = fetchFn.mock.calls[0];
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://gmail.googleapis.com/gmail/v1/users/me/threads/th%2F1');
    expect(parsed.searchParams.get('format')).toBe('metadata');
    const asked = parsed.searchParams.getAll('metadataHeaders');
    expect(asked).toContain('From');
    expect(asked).toContain('Auto-Submitted');
    // Never the subject or anything that shows the text
    expect(asked).not.toContain('Subject');
    expect(parsed.searchParams.has('q')).toBe(false);
    expect(init.headers.Authorization).toBe('Bearer at-123');

    expect(result.found).toBe(true);
    expect(result.messages).toHaveLength(2);
    expect(result.messages[1]).toMatchObject({ id: 'm-2', labelIds: ['INBOX'] });
    expect(result.messages[1].headers['auto-submitted']).toBe('auto-replied');
    expect(result.messages[1].internalDate.getTime()).toBe(1766003600000);
  });

  it('says found: false for a thread Gmail does not have', async () => {
    const fetchFn = jest.fn(async () => answer({ error: { status: 'NOT_FOUND' } }, 404));
    expect(await make(fetchFn).getThreadMetadata('at', 'th')).toEqual({ found: false });
  });

  it('throws (never "no reply") when Gmail refuses, fails or cannot be reached', async () => {
    const refused = jest.fn(async () => answer({ error: { status: 'PERMISSION_DENIED' } }, 403));
    await expect(make(refused).getThreadMetadata('at', 'th')).rejects.toMatchObject({ status: 409 });

    const broken = jest.fn(async () => answer({}, 500));
    await expect(make(broken).getThreadMetadata('at', 'th')).rejects.toMatchObject({ status: 502 });

    const noMessages = jest.fn(async () => answer({ id: 'th' }));
    await expect(make(noMessages).getThreadMetadata('at', 'th')).rejects.toMatchObject({ status: 502 });

    const offline = jest.fn(async () => {
      throw new Error('offline');
    });
    await expect(make(offline).getThreadMetadata('at', 'th')).rejects.toMatchObject({ status: 502 });
  });
});
