import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { GmailAccount } from '../src/models/GmailAccount.js';
import { Message } from '../src/models/Message.js';
import { Outreach } from '../src/models/Outreach.js';
import { Reply } from '../src/models/Reply.js';
import { User } from '../src/models/User.js';
import { gmailLimiter } from '../src/middleware/rateLimit.js';
import { encryptToken } from '../src/utils/tokenCrypto.js';

const USER = '507f1f77bcf86cd799439011';
const CAMPAIGN = '507f1f77bcf86cd799439044';
const OUTREACH = '507f1f77bcf86cd799439055';
const CONTACT = '507f1f77bcf86cd799439031';
const BASE = `/api/campaigns/${CAMPAIGN}/outreach/${OUTREACH}/replies`;
const H = { 'X-ReachFlow-Client': 'web' };
const READ = 'https://www.googleapis.com/auth/gmail.metadata';
const SEND = 'https://www.googleapis.com/auth/gmail.send';

let db;
let calls; // every address the server asked Google for

const chain = (value) => {
  const q = Object.assign(Promise.resolve(value), { select: () => q, sort: () => q });
  return q;
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const gm = (id, from, time, extraHeaders = [], labelIds = ['INBOX']) => ({
  id,
  labelIds,
  internalDate: String(time),
  payload: { headers: [{ name: 'From', value: from }, ...extraHeaders] },
});

beforeEach(async () => {
  await gmailLimiter.resetKey(USER);
  calls = [];
  db = {
    replies: [],
    account: GmailAccount.hydrate({
      _id: '507f1f77bcf86cd799439aaa',
      user: USER,
      googleSub: 'g',
      email: 'me@gmail.com',
      encryptedRefreshToken: encryptToken('1//refresh', USER),
      scopes: ['openid', SEND, READ],
      status: 'connected',
      connectedAt: new Date(),
    }),
    sent: Message.hydrate({
      _id: '507f1f77bcf86cd799439bbb',
      user: USER,
      outreach: OUTREACH,
      campaign: CAMPAIGN,
      contact: CONTACT,
      draft: '507f1f77bcf86cd799439066',
      draftVersion: 1,
      kind: 'initial',
      status: 'sent',
      from: 'me@gmail.com',
      to: 'asha@example.com',
      subject: 'Hello',
      approvalHash: 'a'.repeat(64),
      gmailMessageId: 'm-1',
      gmailThreadId: 'th-1',
    }),
    thread: [gm('m-1', 'Me <me@gmail.com>', 1766000000000, [], ['SENT'])],
    threadStatus: 200,
  };

  const user = User.hydrate({ _id: USER, name: 'T', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockImplementation(() => Object.assign(Promise.resolve(user), { select: async () => user }));
  jest.spyOn(Campaign, 'findOne').mockImplementation(async () =>
    Campaign.hydrate({ _id: CAMPAIGN, user: USER, name: 'B', company: 'Acme', roleTitle: 'R', status: 'active' })
  );
  jest.spyOn(Outreach, 'findOne').mockImplementation(async () =>
    Outreach.hydrate({ _id: OUTREACH, user: USER, campaign: CAMPAIGN, contact: CONTACT, stage: 'sent' })
  );
  jest.spyOn(Message, 'findOne').mockImplementation(() => chain(db.sent));
  jest.spyOn(GmailAccount, 'findOne').mockImplementation(() => chain(db.account));
  jest.spyOn(Message, 'updateOne').mockImplementation(async (filter, update) => {
    db.checkedAt = update.$set.replyCheckedAt;
    return { modifiedCount: 1 };
  });
  jest.spyOn(GmailAccount, 'updateOne').mockImplementation(async () => ({}));
  jest.spyOn(Reply, 'find').mockImplementation(() => chain(db.replies.map((r) => Reply.hydrate(r))));
  jest.spyOn(Reply, 'updateOne').mockImplementation(async (filter, update, options) => {
    const exists = db.replies.some((r) => r.gmailMessageId === filter.gmailMessageId && String(r.user) === String(filter.user));
    if (exists || !options?.upsert) return { upsertedCount: 0 };
    db.replies.push({ _id: `507f1f77bcf86cd7994390${String(db.replies.length).padStart(2, '0')}`, ...update.$setOnInsert });
    return { upsertedCount: 1 };
  });
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    calls.push(String(url));
    if (String(url).startsWith('https://oauth2.googleapis.com/token')) return json({ access_token: 'at', expires_in: 3600 });
    if (String(url).includes('/threads/')) {
      return db.threadStatus === 200 ? json({ id: 'th-1', messages: db.thread }) : json({ error: { status: 'X' } }, db.threadStatus);
    }
    throw new Error(`unexpected address ${url}`);
  });
});

afterEach(() => jest.restoreAllMocks());

const session = () => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER, expiresIn: 60 })}`;
const list = () => request(app).get(BASE).set('Cookie', session());
const check = () => request(app).post(`${BASE}/check`).set('Cookie', session()).set(H);
const threadCalls = () => calls.filter((url) => url.includes('/threads/'));

describe('GET replies', () => {
  it('needs a login', async () => {
    await request(app).get(BASE).expect(401);
  });

  it('lists what was found without contacting Google', async () => {
    db.replies = [
      { _id: '507f1f77bcf86cd799439c01', kind: 'reply', fromAddress: 'asha@example.com', receivedAt: new Date('2026-12-20T10:00:00Z'), detectedAt: new Date(), gmailMessageId: 'secret-m', gmailThreadId: 'secret-t' },
    ];
    const res = await list().expect(200);

    expect(res.body.data.replies).toHaveLength(1);
    expect(res.body.data.replies[0]).toMatchObject({ kind: 'reply', fromAddress: 'asha@example.com' });
    expect(JSON.stringify(res.body)).not.toContain('secret');
    expect(res.body.data.lastCheckedAt).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe('POST replies/check', () => {
  it('needs a login and the client header', async () => {
    await request(app).post(`${BASE}/check`).set(H).expect(401);
    await request(app).post(`${BASE}/check`).set('Cookie', session()).expect(403);
  });

  it('asks Gmail about ONLY the saved thread, and reports nothing new when there is no answer', async () => {
    const res = await check().expect(200);

    expect(threadCalls()).toHaveLength(1);
    expect(threadCalls()[0]).toContain('/threads/th-1?');
    expect(res.body.message).toBe('Nothing new');
    expect(res.body.data).toMatchObject({ found: true, added: 0, replies: [] });
    // The time of the check is saved, so the worker does not ask again straight away
    expect(db.checkedAt).toBeInstanceOf(Date);
  });

  it('stores a real reply, an automatic answer and a bounce, and skips our own email', async () => {
    db.thread.push(
      gm('m-2', 'Asha <asha@example.com>', 1766003600000),
      gm('m-3', 'Asha <asha@example.com>', 1766007200000, [{ name: 'Auto-Submitted', value: 'auto-replied' }]),
      gm('m-4', 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>', 1766010800000)
    );
    const res = await check().expect(200);

    expect(res.body.message).toBe('Found 3 new messages');
    expect(res.body.data.added).toBe(3);
    expect(res.body.data.replies.map((r) => r.kind)).toEqual(['reply', 'auto-reply', 'bounce']);
    expect(db.replies).toHaveLength(3);
    // Only facts from headers are stored: no text, no subject
    expect(Object.keys(db.replies[0]).sort()).toEqual(
      ['_id', 'campaign', 'contact', 'detectedAt', 'fromAddress', 'gmailMessageId', 'gmailThreadId', 'kind', 'outreach', 'receivedAt', 'user'].sort()
    );
  });

  it('checking again does not duplicate anything', async () => {
    db.thread.push(gm('m-2', 'Asha <asha@example.com>', 1766003600000));
    await check().expect(200);
    const second = await check().expect(200);

    expect(second.body.message).toBe('Nothing new');
    expect(second.body.data.added).toBe(0);
    expect(db.replies).toHaveLength(1);
  });

  it('changes nothing but the reply records: no stage, no draft, no suppression', async () => {
    const stage = jest.spyOn(Outreach, 'updateOne').mockImplementation(async () => ({}));
    db.thread.push(gm('m-2', 'Asha <asha@example.com>', 1766003600000));
    await check().expect(200);
    expect(stage).not.toHaveBeenCalled();
  });

  it('says so when Gmail does not have the thread, and keeps what was found before', async () => {
    db.threadStatus = 404;
    const res = await check().expect(200);
    expect(res.body.message).toBe('Gmail could not find that email thread');
    expect(res.body.data.found).toBe(false);
  });

  it('is an error, never "no reply", when Gmail refuses or fails', async () => {
    db.threadStatus = 403;
    const refused = await check().expect(409);
    expect(refused.body.message).toMatch(/connect Gmail again/i);

    db.threadStatus = 500;
    await check().expect(502);
  });

  it('refuses without a sent email, and without a thread id', async () => {
    db.sent = null;
    await check().expect(409);
    db.sent = Message.hydrate({ ...db.sent?.toObject?.(), user: USER, outreach: OUTREACH, campaign: CAMPAIGN, contact: CONTACT, draft: '507f1f77bcf86cd799439066', draftVersion: 1, status: 'sent', from: 'a@b.c', to: 'd@e.f', subject: 's', approvalHash: 'a'.repeat(64) });
    await check().expect(409);
    expect(calls).toHaveLength(0);
  });

  it('refuses before contacting Google when Gmail is missing, ended, or lacks the read permission', async () => {
    db.account = null;
    await check().expect(409);

    db.account = GmailAccount.hydrate({ user: USER, googleSub: 'g', email: 'me@gmail.com', scopes: [SEND], status: 'connected', connectedAt: new Date() });
    const noRead = await check().expect(409);
    expect(noRead.body.message).toMatch(/one more Gmail permission/);

    db.account = GmailAccount.hydrate({ user: USER, googleSub: 'g', email: 'me@gmail.com', scopes: [SEND, READ], status: 'needs-reconnect', connectedAt: new Date() });
    await check().expect(409);
    expect(calls).toHaveLength(0);
  });

  it('is rate limited like the other Gmail calls', async () => {
    for (let i = 0; i < 30; i += 1) await check().expect(200);
    await check().expect(429);
  });
});
