import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { Draft } from '../src/models/Draft.js';
import { Message } from '../src/models/Message.js';
import { Outreach } from '../src/models/Outreach.js';
import { User } from '../src/models/User.js';
import { gmailLimiter } from '../src/middleware/rateLimit.js';

const USER = '507f1f77bcf86cd799439011';
const CAMPAIGN = '507f1f77bcf86cd799439044';
const OUTREACH = '507f1f77bcf86cd799439055';
const CONTACT = '507f1f77bcf86cd799439031';
const DRAFT = '507f1f77bcf86cd799439066';
const MESSAGE = '507f1f77bcf86cd799439bbb';
const BASE = `/api/campaigns/${CAMPAIGN}/outreach/${OUTREACH}/delivery`;
const H = { 'X-ReachFlow-Client': 'web' };

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000);

let db; // the fake database
let order; // what happened, in order

const chain = (value) => {
  const q = Object.assign(Promise.resolve(value), { select: () => q, sort: () => q });
  return q;
};

// A send record in the given state. "events" are oldest first
function message(status, { minutes = 1, extra = {} } = {}) {
  return Message.hydrate({
    _id: MESSAGE,
    user: USER,
    outreach: OUTREACH,
    campaign: CAMPAIGN,
    contact: CONTACT,
    draft: DRAFT,
    draftVersion: 2,
    kind: 'initial',
    status,
    from: 'me@gmail.com',
    to: 'asha@example.com',
    subject: 'Hello Asha',
    approvalHash: 'a'.repeat(64),
    gmailMessageId: status === 'sent' ? 'gm-secret-id' : undefined,
    gmailThreadId: status === 'sent' ? 'th-secret-id' : undefined,
    events: [
      { status: 'sending', at: minutesAgo(minutes + 1), note: 'claimed' },
      { status, at: minutesAgo(minutes), note: 'note' },
    ].slice(0, status === 'sending' ? 1 : 2),
    ...extra,
  });
}

beforeEach(async () => {
  await gmailLimiter.resetKey(USER);
  order = [];
  db = {
    campaign: Campaign.hydrate({ _id: CAMPAIGN, user: USER, name: 'B', company: 'Acme', roleTitle: 'R', status: 'active' }),
    outreach: Outreach.hydrate({ _id: OUTREACH, user: USER, campaign: CAMPAIGN, contact: CONTACT, stage: 'approved' }),
    message: message('unknown'),
  };

  const user = User.hydrate({ _id: USER, name: 'T', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockImplementation(() => Object.assign(Promise.resolve(user), { select: async () => user }));
  jest.spyOn(Campaign, 'findOne').mockImplementation(async () => db.campaign);
  jest.spyOn(Outreach, 'findOne').mockImplementation(async () => db.outreach);
  jest.spyOn(Draft, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    order.push('draft-updated');
    db.draftUpdate = { filter, update };
    return {};
  });
  jest.spyOn(Outreach, 'updateOne').mockImplementation(async (filter, update) => {
    order.push('stage-updated');
    db.stageUpdate = { filter, update };
    return {};
  });
  jest.spyOn(Message, 'findOne').mockImplementation(() => chain(db.message));
  jest.spyOn(Message, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    const m = db.message;
    if (!m || m.status !== filter.status || String(m._id) !== String(filter._id)) return null;
    order.push(`message-${update.$set.status}`);
    for (const [k, v] of Object.entries(update.$set)) m.set(k, v);
    m.events.push(update.$push.events);
    return m;
  });
  jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    throw new Error('resolving must never contact Google');
  });
});

afterEach(() => jest.restoreAllMocks());

const session = () => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER, expiresIn: 60 })}`;
const check = () => request(app).get(BASE).set('Cookie', session());
const resolve = (body) => request(app).post(`${BASE}/resolve`).set('Cookie', session()).set(H).send(body);
const SENT = { outcome: 'sent', confirm: true };
const NOT_SENT = { outcome: 'not-sent', confirm: true };

describe('GET delivery', () => {
  it('needs a login', async () => {
    await request(app).get(BASE).expect(401);
  });

  it('is null when nothing was ever tried', async () => {
    db.message = null;
    const res = await check().expect(200);
    expect(res.body.data.delivery).toBeNull();
  });

  it('describes an unknown outcome and says it can be resolved', async () => {
    const res = await check().expect(200);
    expect(res.body.data.delivery).toMatchObject({
      status: 'unknown',
      to: 'asha@example.com',
      from: 'me@gmail.com',
      subject: 'Hello Asha',
      needsCheck: true,
      inProgress: false,
      canResolve: true,
    });
  });

  it('never shows the Gmail ids or the approval fingerprint', async () => {
    db.message = message('sent', { extra: { sentAt: minutesAgo(3) } });
    db.outreach.stage = 'sent';
    const res = await check().expect(200);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/gm-secret-id|th-secret-id|aaaaaaaa/);
    expect(res.body.data.delivery).toMatchObject({ status: 'sent', needsCheck: false, canResolve: false });
  });

  it('says a recent send is still in progress, and cannot be resolved yet', async () => {
    db.message = message('sending', { minutes: 1 });
    const res = await check().expect(200);
    expect(res.body.data.delivery).toMatchObject({ status: 'sending', inProgress: true, canResolve: false });
  });

  it('treats a send that never finished (over 5 minutes) as resolvable', async () => {
    db.message = message('sending', { minutes: 10 });
    const res = await check().expect(200);
    expect(res.body.data.delivery).toMatchObject({ status: 'sending', inProgress: false, canResolve: true });
  });

  it('a clear refusal needs no check', async () => {
    db.message = message('failed');
    const res = await check().expect(200);
    expect(res.body.data.delivery).toMatchObject({ status: 'failed', needsCheck: false, canResolve: false });
  });

  it('repairs a person whose email was sent but whose draft and stage were not updated', async () => {
    db.message = message('sent', { extra: { sentAt: minutesAgo(3) } });
    db.outreach.stage = 'approved'; // the update after the send had failed

    await check().expect(200);

    expect(order).toEqual(['draft-updated', 'stage-updated']);
    expect(String(db.draftUpdate.filter._id)).toBe(DRAFT);
    // only a draft that is approved, or scheduled (a worker sent it), is moved to sent
    expect(db.draftUpdate.filter.status).toEqual({ $in: ['approved', 'scheduled'] });
    expect(db.stageUpdate.filter).toMatchObject({ stage: { $in: ['approved', 'scheduled'] } });
    expect(db.stageUpdate.update).toEqual({ $set: { stage: 'sent' } });
  });

  it('also repairs a person whose email was sent by a scheduled send', async () => {
    db.message = message('sent', { extra: { sentAt: minutesAgo(3) } });
    db.outreach.stage = 'scheduled'; // the worker sent it, but the update after the send failed

    await check().expect(200);

    expect(order).toEqual(['draft-updated', 'stage-updated']);
  });

  it('does not write anything when everything is already in step', async () => {
    db.message = message('sent', { extra: { sentAt: minutesAgo(3) } });
    db.outreach.stage = 'sent';
    await check().expect(200);
    expect(order).toEqual([]);
  });

  it('still answers if the repair fails', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    db.message = message('sent', { extra: { sentAt: minutesAgo(3) } });
    Draft.findOneAndUpdate.mockRejectedValue(new Error('database down'));

    const res = await check().expect(200);

    expect(res.body.data.delivery.status).toBe('sent');
    error.mockRestore();
  });
});

describe('POST delivery/resolve', () => {
  it('needs the client header', async () => {
    await request(app).post(`${BASE}/resolve`).set('Cookie', session()).send(SENT).expect(403);
  });

  it.each([
    ['no body', {}],
    ['no confirm', { outcome: 'sent' }],
    ['confirm false', { outcome: 'sent', confirm: false }],
    ['confirm as text', { outcome: 'sent', confirm: 'true' }],
    ['an unknown outcome', { outcome: 'maybe', confirm: true }],
    ['an extra field', { outcome: 'sent', confirm: true, status: 'sent' }],
  ])('refuses %s and changes nothing', async (name, body) => {
    await resolve(body).expect(400);
    expect(order).toEqual([]);
    expect(db.message.status).toBe('unknown');
  });

  it('"sent": records it, with a note, and brings the draft and person in step', async () => {
    const res = await resolve(SENT).expect(200);

    expect(res.body.data.delivery).toMatchObject({ status: 'sent', needsCheck: false, canResolve: false });
    expect(db.message.status).toBe('sent');
    expect(db.message.sentAt).toBeInstanceOf(Date);
    expect(db.message.events.at(-1)).toMatchObject({ status: 'sent' });
    expect(db.message.events.at(-1).note).toMatch(/you confirmed it was sent/);
    expect(order).toEqual(['message-sent', 'draft-updated', 'stage-updated']);
    expect(fetch).not.toHaveBeenCalled(); // never contacts Google
  });

  it('"not-sent": the record becomes failed, so a new try is allowed; draft and stage are untouched', async () => {
    const res = await resolve(NOT_SENT).expect(200);

    expect(res.body.data.delivery).toMatchObject({ status: 'failed', needsCheck: false });
    expect(db.message.status).toBe('failed');
    expect(db.message.events.at(-1).note).toMatch(/you confirmed it was not sent/);
    expect(order).toEqual(['message-failed']);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('works for a send that never finished', async () => {
    db.message = message('sending', { minutes: 10 });
    await resolve(NOT_SENT).expect(200);
    expect(db.message.status).toBe('failed');
  });

  it('refuses while a send is still in progress', async () => {
    db.message = message('sending', { minutes: 1 });
    const res = await resolve(NOT_SENT).expect(409);
    expect(res.body.message).toMatch(/still in progress/);
    expect(order).toEqual([]);
    expect(db.message.status).toBe('sending');
  });

  it.each(['sent', 'failed'])('refuses an email that is already settled (%s)', async (status) => {
    db.message = message(status);
    const res = await resolve(SENT).expect(409);
    expect(res.body.message).toMatch(/already settled/);
    expect(order).toEqual([]);
  });

  it('says 404 when nothing was ever tried', async () => {
    db.message = null;
    await resolve(SENT).expect(404);
  });

  it('two answers at the same moment: only one counts', async () => {
    const [a, b] = await Promise.all([resolve(SENT), resolve(NOT_SENT)]);

    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(order.filter((step) => step.startsWith('message-'))).toHaveLength(1);
  });

  it('keeps the answer even if the draft and stage updates fail, and the page repairs it later', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    Draft.findOneAndUpdate.mockRejectedValue(new Error('database down'));

    const res = await resolve(SENT).expect(200);

    expect(res.body.data.delivery.status).toBe('sent');
    expect(db.message.status).toBe('sent');
    error.mockRestore();
  });

  it('is limited per user', async () => {
    db.message = message('sent'); // every call is refused with 409, but still counts
    for (let i = 0; i < 30; i += 1) await resolve(SENT).expect(409);
    await resolve(SENT).expect(429);
  });
});
