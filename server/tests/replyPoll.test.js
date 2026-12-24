import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { GmailAccount } from '../src/models/GmailAccount.js';
import { Message } from '../src/models/Message.js';
import { Outreach } from '../src/models/Outreach.js';
import { Reply } from '../src/models/Reply.js';
import {
  LOOKBACK_MS,
  MAX_THREADS_PER_RUN,
  RECHECK_AFTER_MS,
  pollReplies,
} from '../src/services/replyPoll.service.js';
import { encryptToken } from '../src/utils/tokenCrypto.js';

const NOW = new Date('2026-12-24T10:00:00Z');
const READ = 'https://www.googleapis.com/auth/gmail.metadata';
const SEND = 'https://www.googleapis.com/auth/gmail.send';
const id = (n) => String(n).padStart(24, '0');

let db;
let finds; // what the worker asked MongoDB for
let threadCalls;

const chain = (value) => {
  const q = Object.assign(Promise.resolve(value), { select: () => q, sort: () => q, limit: () => q });
  return q;
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const account = (userN, extra = {}) =>
  GmailAccount.hydrate({
    _id: id(900 + userN),
    user: id(userN),
    googleSub: `g${userN}`,
    email: `user${userN}@gmail.com`,
    encryptedRefreshToken: encryptToken('1//refresh', id(userN)),
    scopes: ['openid', SEND, READ],
    status: 'connected',
    connectedAt: NOW,
    ...extra,
  });

const sentMessage = (n, userN, extra = {}) =>
  Message.hydrate({
    _id: id(100 + n),
    user: id(userN),
    outreach: id(200 + n),
    campaign: id(300),
    contact: id(400 + n),
    draft: id(500 + n),
    draftVersion: 1,
    kind: 'initial',
    status: 'sent',
    from: `user${userN}@gmail.com`,
    to: `p${n}@example.com`,
    subject: 'Hello',
    approvalHash: 'a'.repeat(64),
    gmailMessageId: `m${n}`,
    gmailThreadId: `th-${n}`,
    sentAt: new Date(NOW.getTime() - 86400000),
    ...extra,
  });
const outreachRow = (n, stage = 'sent') =>
  Outreach.hydrate({ _id: id(200 + n), user: id(1), campaign: id(300), contact: id(400 + n), stage });

beforeEach(() => {
  finds = {};
  threadCalls = [];
  db = {
    accounts: [account(1)],
    messages: [sentMessage(1, 1)],
    outreach: [outreachRow(1)],
    replies: [],
    threads: {}, // thread id -> array of Gmail messages, or a status number
  };

  jest.spyOn(GmailAccount, 'find').mockImplementation((query) => {
    finds.account = query;
    return chain(db.accounts);
  });
  jest.spyOn(GmailAccount, 'findOne').mockImplementation((query) =>
    chain(db.accounts.find((a) => String(a.user) === String(query.user)) ?? null)
  );
  jest.spyOn(GmailAccount, 'updateOne').mockImplementation(async () => ({}));
  jest.spyOn(Message, 'find').mockImplementation((query) => {
    finds.message = query;
    return chain(db.messages);
  });
  jest.spyOn(Message, 'updateOne').mockImplementation(async (filter, update) => {
    const row = db.messages.find((m) => String(m._id) === String(filter._id));
    // Honour "only if still due": the claim fails when another run just took it
    const checked = row?.replyCheckedAt;
    if (!row || (checked && checked > new Date(NOW.getTime() - RECHECK_AFTER_MS) && filter.$or)) return { modifiedCount: 0 };
    row.replyCheckedAt = update.$set.replyCheckedAt;
    return { modifiedCount: 1 };
  });
  jest.spyOn(Outreach, 'find').mockImplementation((query) => {
    finds.outreach = query;
    return chain(db.outreach.filter((o) => o.stage === query.stage));
  });
  jest.spyOn(Reply, 'find').mockImplementation((query) => {
    finds.reply = query;
    return chain(db.replies.filter((r) => query.kind.$in.includes(r.kind)));
  });
  jest.spyOn(Reply, 'updateOne').mockImplementation(async (filter, update) => {
    if (db.replies.some((r) => r.gmailMessageId === filter.gmailMessageId)) return { upsertedCount: 0 };
    db.replies.push({ ...update.$setOnInsert });
    return { upsertedCount: 1 };
  });
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const text = String(url);
    if (text.startsWith('https://oauth2.googleapis.com/token')) return json({ access_token: 'at', expires_in: 3600 });
    const threadId = decodeURIComponent(text.match(/threads\/([^?]+)/)[1]);
    threadCalls.push(threadId);
    const thread = db.threads[threadId];
    if (typeof thread === 'number') return json({ error: { status: 'X' } }, thread);
    return json({ id: threadId, messages: thread ?? [] });
  });
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

const own = (n) => ({ id: `own-${n}`, labelIds: ['SENT'], internalDate: '1766000000000', payload: { headers: [{ name: 'From', value: 'user1@gmail.com' }] } });
const answer = (mid, from = 'Asha <asha@example.com>', headers = []) => ({
  id: mid,
  labelIds: ['INBOX'],
  internalDate: '1766003600000',
  payload: { headers: [{ name: 'From', value: from }, ...headers] },
});
const run = () => pollReplies({ now: NOW, pauseMs: 0 });

describe('pollReplies', () => {
  it('asks only about accounts that are connected and allowed to read, and about recent sent emails that are due', async () => {
    db.threads['th-1'] = [own(1)];
    await run();

    expect(finds.account).toEqual({ status: 'connected', scopes: READ });
    expect(finds.message).toMatchObject({ kind: 'initial', status: 'sent' });
    expect(finds.message.user.$in.map(String)).toEqual([id(1)]);
    expect(finds.message.sentAt.$gte.getTime()).toBe(NOW.getTime() - LOOKBACK_MS);
    expect(finds.message.$or).toEqual(
      expect.arrayContaining([{ replyCheckedAt: { $lt: new Date(NOW.getTime() - RECHECK_AFTER_MS) } }])
    );
    expect(finds.outreach.stage).toBe('sent');
  });

  it('does nothing, and does not look in MongoDB for messages, when no account can read', async () => {
    db.accounts = [];
    expect(await run()).toEqual({ checked: 0, added: 0, skipped: 0, errors: 0 });
    expect(finds.message).toBeUndefined();
    expect(threadCalls).toHaveLength(0);
  });

  it('asks Gmail only about the saved thread, saves a reply and marks the time', async () => {
    db.threads['th-1'] = [own(1), answer('r-1')];
    const result = await run();

    expect(threadCalls).toEqual(['th-1']);
    expect(result).toMatchObject({ checked: 1, added: 1, errors: 0 });
    expect(db.replies).toHaveLength(1);
    expect(db.replies[0]).toMatchObject({ kind: 'reply', fromAddress: 'asha@example.com' });
    expect(db.messages[0].replyCheckedAt).toEqual(NOW);
  });

  it('changes nothing but replies and the check time (no stage, no draft)', async () => {
    const stage = jest.spyOn(Outreach, 'updateOne').mockImplementation(async () => ({}));
    db.threads['th-1'] = [own(1), answer('r-1')];
    await run();
    expect(stage).not.toHaveBeenCalled();
  });

  it('a second run right away asks about nothing (the thread was checked a moment ago)', async () => {
    db.threads['th-1'] = [own(1)];
    await run();
    threadCalls.length = 0;
    // The first run set replyCheckedAt = NOW, so MongoDB would not return this message as due
    db.messages = [];
    await run();
    expect(threadCalls).toHaveLength(0);
  });

  it('skips a thread another run claimed a moment ago', async () => {
    db.messages[0].replyCheckedAt = new Date(NOW.getTime() - 1000);
    db.threads['th-1'] = [answer('r-1')];
    const result = await run();
    expect(threadCalls).toHaveLength(0);
    expect(result.skipped).toBe(1);
  });

  it('stops watching people who replied or whose email bounced, and people no longer at stage sent', async () => {
    db.messages = [sentMessage(1, 1), sentMessage(2, 1), sentMessage(3, 1), sentMessage(4, 1)];
    db.outreach = [outreachRow(1), outreachRow(2), outreachRow(3, 'declined'), outreachRow(4)];
    db.replies = [
      { outreach: id(201), kind: 'reply' },
      { outreach: id(202), kind: 'bounce' },
      { outreach: id(204), kind: 'auto-reply' }, // an out-of-office is not an answer: keep watching
    ];
    db.threads['th-4'] = [own(4)];
    const result = await run();

    expect(threadCalls).toEqual(['th-4']);
    expect(result.skipped).toBe(3);
  });

  it('asks about at most MAX_THREADS_PER_RUN threads in one run', async () => {
    const n = MAX_THREADS_PER_RUN + 5;
    db.messages = Array.from({ length: n }, (_, i) => sentMessage(i + 1, 1));
    db.outreach = Array.from({ length: n }, (_, i) => outreachRow(i + 1));
    const result = await run();
    expect(threadCalls).toHaveLength(MAX_THREADS_PER_RUN);
    expect(result.checked).toBe(MAX_THREADS_PER_RUN);
  });

  it('after Gmail refuses one user, leaves that user alone but still serves the others', async () => {
    db.accounts = [account(1), account(2)];
    db.messages = [sentMessage(1, 1), sentMessage(2, 1), sentMessage(3, 2)];
    db.outreach = [outreachRow(1), outreachRow(2), outreachRow(3)];
    db.threads['th-1'] = 403;
    db.threads['th-3'] = [answer('r-3')];
    const result = await run();

    // user 1: one call, one error, the second thread is not tried. user 2 is served
    expect(threadCalls).toEqual(['th-1', 'th-3']);
    expect(result).toMatchObject({ checked: 1, errors: 1, added: 1 });
    expect(db.replies).toHaveLength(1);
  });

  it('never throws because of one failing thread, and says nothing about the person in the log', async () => {
    db.threads['th-1'] = 500;
    const result = await run();
    expect(result.errors).toBe(1);
    const logged = console.error.mock.calls.flat().join(' ');
    expect(logged).not.toContain('example.com');
    expect(logged).not.toContain('th-1');
  });

  it('a thread Gmail no longer has is counted as checked, not as a reply', async () => {
    db.threads['th-1'] = 404;
    const result = await run();
    expect(result).toMatchObject({ checked: 1, added: 0, errors: 0 });
    expect(db.replies).toHaveLength(0);
  });
});
