import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';

// The queue is switched on for this file, and BullMQ is replaced by a fake that keeps jobs in
// memory. Nothing here needs Redis, MongoDB or Google. (Settings are read when the app loads,
// so everything below is imported after they are set)
process.env.REDIS_URL = 'redis://127.0.0.1:6390';

const USER = '507f1f77bcf86cd799439011';
const CAMPAIGN = '507f1f77bcf86cd799439044';
const OUTREACH = '507f1f77bcf86cd799439055';
const CONTACT = '507f1f77bcf86cd799439031';
const DRAFT = '507f1f77bcf86cd799439066';
const RESUME = '507f1f77bcf86cd799439077';
const SCHEDULE = '507f1f77bcf86cd799439ccc';
const BASE = `/api/campaigns/${CAMPAIGN}/outreach/${OUTREACH}`;
const H = { 'X-ReachFlow-Client': 'web' };
const SEND = 'https://www.googleapis.com/auth/gmail.send';
const MINUTE = 60 * 1000;

// ---- the fake queue
const fake = { jobs: new Map(), readyError: null, addError: null, removeError: null, queue: null };

class FakeQueue {
  constructor() {
    fake.queue = this;
    this.on = () => this;
    this.close = jest.fn(async () => {});
    this.waitUntilReady = jest.fn(async () => {
      if (fake.readyError) throw fake.readyError;
    });
    this.add = jest.fn(async (name, data, opts) => {
      if (fake.addError) throw fake.addError;
      if (fake.jobs.has(opts.jobId)) return fake.jobs.get(opts.jobId); // BullMQ ignores a repeated id
      const job = {
        id: opts.jobId,
        name,
        data,
        opts,
        state: opts.delay ? 'delayed' : 'waiting',
        getState: async () => job.state,
        remove: jest.fn(async () => {
          if (fake.removeError) throw fake.removeError;
          fake.jobs.delete(opts.jobId);
        }),
      };
      fake.jobs.set(opts.jobId, job);
      return job;
    });
    this.getJob = jest.fn(async (id) => fake.jobs.get(id) ?? null);
  }
}

jest.unstable_mockModule('bullmq', () => ({ Queue: FakeQueue, Worker: class {} }));
jest.unstable_mockModule('ioredis', () => ({ Redis: class { on() {} disconnect() {} } }));

const { default: app } = await import('../src/app.js');
const { Campaign } = await import('../src/models/Campaign.js');
const { Contact } = await import('../src/models/Contact.js');
const { Draft } = await import('../src/models/Draft.js');
const { GmailAccount } = await import('../src/models/GmailAccount.js');
const { Message } = await import('../src/models/Message.js');
const { Outreach } = await import('../src/models/Outreach.js');
const { Resume } = await import('../src/models/Resume.js');
const { Schedule } = await import('../src/models/Schedule.js');
const { SendSettings } = await import('../src/models/SendSettings.js');
const { zonedParts } = await import('../src/utils/sendWindow.js');
const { Suppression } = await import('../src/models/Suppression.js');
const { User } = await import('../src/models/User.js');
const { sendLimiter } = await import('../src/middleware/rateLimit.js');
const { approvalHash } = await import('../src/utils/approvalHash.js');
const { encryptToken } = await import('../src/utils/tokenCrypto.js');
const { hashEmail } = await import('../src/services/suppression.service.js');
const { closeOutreachQueue } = await import('../src/queues/outreachQueue.js');
const { resetRedisErrorLog } = await import('../src/config/redis.js');
const { processSendJob, reconcileSchedules, LATE_LIMIT_MS, STUCK_RUNNING_MS } = await import('../src/services/schedule.service.js');

const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

let db; // the fake database
let order; // what happened, in order
let gmailCalls;
let gmailAnswer;
let onList;

const chain = (value) => {
  const q = Object.assign(Promise.resolve(value), { select: () => q, sort: () => q });
  return q;
};

// Does a document fit a MongoDB filter? Supports plain values, $in and $lt
function fits(doc, filter) {
  return Object.entries(filter).every(([key, wanted]) => {
    const actual = doc.get(key);
    if (wanted && typeof wanted === 'object' && '$in' in wanted) return wanted.$in.map(String).includes(String(actual));
    if (wanted && typeof wanted === 'object' && '$lt' in wanted) return actual != null && actual < wanted.$lt;
    return String(actual) === String(wanted);
  });
}

function apply(doc, update) {
  for (const [key, value] of Object.entries(update.$set ?? {})) doc.set(key, value);
  for (const key of Object.keys(update.$unset ?? {})) doc.set(key, undefined);
  for (const [key, value] of Object.entries(update.$push ?? {})) doc.get(key).push(value);
}

const approvedDraft = (overrides = {}) =>
  Draft.hydrate({
    _id: DRAFT,
    user: USER,
    outreach: OUTREACH,
    campaign: CAMPAIGN,
    contact: CONTACT,
    version: 2,
    status: 'approved',
    source: 'user',
    subject: 'Hello Asha',
    body: 'Hi Asha,\n\nI would be grateful for your advice.\n\nThanks, Mayank',
    approval: {
      hash: approvalHash({
        email: 'asha@example.com',
        subject: 'Hello Asha',
        body: 'Hi Asha,\n\nI would be grateful for your advice.\n\nThanks, Mayank',
        resumeId: RESUME,
      }),
      approvedAt: new Date(),
      acknowledgedWarnings: false,
    },
    statusHistory: [{ status: 'drafted', at: new Date() }],
    ...overrides,
  });

// A schedule row as the worker finds it
const row = (overrides = {}) =>
  Schedule.hydrate({
    _id: SCHEDULE,
    user: USER,
    outreach: OUTREACH,
    campaign: CAMPAIGN,
    contact: CONTACT,
    draft: DRAFT,
    draftVersion: 2,
    kind: 'initial',
    sendAt: new Date(),
    status: 'scheduled',
    runId: 'run-1',
    events: [{ status: 'scheduled', at: new Date(), note: 'for later' }],
    ...overrides,
  });

// The state right after the user scheduled: draft and person are "scheduled"
function scheduledState(overrides = {}) {
  db.draft = approvedDraft({ status: 'scheduled' });
  db.outreach.stage = 'scheduled';
  db.schedule = row(overrides);
}

const job = (data = { scheduleId: SCHEDULE, runId: 'run-1' }) => ({ name: 'send', data });

beforeEach(async () => {
  await sendLimiter.resetKey(USER);
  resetRedisErrorLog();
  fake.jobs = new Map();
  fake.readyError = null;
  fake.addError = null;
  fake.removeError = null;
  fake.queue = null;
  order = [];
  gmailCalls = [];
  onList = [];
  gmailAnswer = () => reply({ id: 'gm-1', threadId: 'th-1', labelIds: ['SENT'] });

  db = {
    campaign: Campaign.hydrate({ _id: CAMPAIGN, user: USER, name: 'B', company: 'Acme', roleTitle: 'R', status: 'active', resume: RESUME }),
    outreach: Outreach.hydrate({ _id: OUTREACH, user: USER, campaign: CAMPAIGN, contact: CONTACT, stage: 'approved' }),
    draft: approvedDraft(),
    newestVersion: 2,
    contact: Contact.hydrate({ _id: CONTACT, user: USER, fullName: 'Asha Rao', email: 'asha@example.com', status: 'active', relationshipType: 'alumni' }),
    resume: Resume.hydrate({ _id: RESUME, user: USER, fileName: 'Mayank-Resume.pdf', size: 1234, sha256: 'x', data: Buffer.from('%PDF-1.4 fake') }),
    message: null,
    schedule: null,
    schedulesCreated: 0,
    account: GmailAccount.hydrate({
      _id: '507f1f77bcf86cd799439aaa',
      user: USER,
      googleSub: 'g1',
      email: 'me@gmail.com',
      encryptedRefreshToken: encryptToken('1//refresh', USER),
      scopes: ['openid', SEND],
      status: 'connected',
      connectedAt: new Date(),
    }),
  };

  const user = User.hydrate({ _id: USER, name: 'T', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockImplementation(() => Object.assign(Promise.resolve(user), { select: async () => user }));
  jest.spyOn(Campaign, 'findOne').mockImplementation(async () => db.campaign);
  jest.spyOn(Outreach, 'findOne').mockImplementation(async () => db.outreach);
  jest.spyOn(Contact, 'findOne').mockImplementation(async () => db.contact);
  jest.spyOn(Resume, 'findOne').mockImplementation(() => chain(db.resume));
  jest.spyOn(Suppression, 'find').mockImplementation(() => ({ select: async () => onList }));
  jest.spyOn(GmailAccount, 'findOne').mockImplementation(() => chain(db.account));
  jest.spyOn(GmailAccount, 'updateOne').mockImplementation(async () => ({}));

  jest.spyOn(Draft, 'findOne').mockImplementation((filter) => chain(filter._id ? db.draft : { version: db.newestVersion }));
  jest.spyOn(Draft, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    if (!db.draft || !fits(db.draft, filter)) return null;
    order.push(`draft-${update.$set.status}`);
    apply(db.draft, update);
    return db.draft;
  });
  jest.spyOn(Outreach, 'updateOne').mockImplementation(async (filter, update) => {
    if (!fits(db.outreach, filter)) return { modifiedCount: 0 };
    order.push(`stage-${update.$set.stage}`);
    apply(db.outreach, update);
    return { modifiedCount: 1 };
  });

  jest.spyOn(Message, 'findOne').mockImplementation(() => chain(db.message));
  jest.spyOn(Message, 'create').mockImplementation(async (doc) => {
    if (db.message) throw Object.assign(new Error('duplicate'), { code: 11000 });
    order.push('claimed');
    db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', ...doc });
    return db.message;
  });
  jest.spyOn(Message, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    const m = db.message;
    if (!m || (filter.status && m.status !== filter.status) || (filter._id && String(m._id) !== String(filter._id))) return null;
    order.push(`message-${update.$set.status}`);
    for (const [k, v] of Object.entries(update.$set)) m.set(k, v);
    for (const k of Object.keys(update.$unset ?? {})) m.set(k, undefined);
    if (update.$push?.events) m.events.push(update.$push.events);
    return m;
  });

  // The one schedule row this person may have
  jest.spyOn(Schedule, 'findOne').mockImplementation((filter) => chain(db.schedule && fits(db.schedule, filter) ? db.schedule : null));
  jest.spyOn(Schedule, 'find').mockImplementation((filter) => {
    const rows = db.schedule && fits(db.schedule, filter) ? [db.schedule] : [];
    return Object.assign(Promise.resolve(rows), { limit: () => Promise.resolve(rows) });
  });
  jest.spyOn(Schedule, 'create').mockImplementation(async (doc) => {
    if (db.schedule) throw Object.assign(new Error('duplicate'), { code: 11000 });
    const created = Schedule.hydrate({ _id: SCHEDULE, ...doc });
    await created.validate(); // the real shape rules
    order.push('schedule-created');
    db.schedulesCreated += 1;
    db.schedule = created;
    return created;
  });
  jest.spyOn(Schedule, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    if (!db.schedule || !fits(db.schedule, filter)) return null;
    order.push(`schedule-${update.$set.status}`);
    apply(db.schedule, update);
    return db.schedule;
  });
  jest.spyOn(Schedule, 'updateOne').mockImplementation(async (filter, update) => {
    if (!db.schedule || !fits(db.schedule, filter)) return { modifiedCount: 0 };
    order.push(`schedule-${update.$set.status}`);
    apply(db.schedule, update);
    return { modifiedCount: 1 };
  });

  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).includes('oauth2.googleapis.com/token')) return reply({ access_token: 'at-123', expires_in: 3599 });
    order.push('gmail');
    gmailCalls.push({ url: String(url), body: JSON.parse(init.body) });
    return gmailAnswer();
  });
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  jest.restoreAllMocks();
  await closeOutreachQueue();
});

const session = () => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER, expiresIn: 60 })}`;
const inMinutes = (n) => new Date(Date.now() + n * MINUTE).toISOString();
const schedule = (body = { sendAt: inMinutes(10), confirm: true }) =>
  request(app).post(`${BASE}/drafts/${DRAFT}/schedule`).set('Cookie', session()).set(H).send(body);
const read = () => request(app).get(`${BASE}/schedule`).set('Cookie', session()).set(H);
const cancel = () => request(app).delete(`${BASE}/schedule`).set('Cookie', session()).set(H);

// ---------------------------------------------------------------- scheduling

describe('POST schedule', () => {
  it('needs a login and the client header', async () => {
    await request(app).post(`${BASE}/drafts/${DRAFT}/schedule`).set(H).send({ sendAt: inMinutes(10), confirm: true }).expect(401);
    await request(app).post(`${BASE}/drafts/${DRAFT}/schedule`).set('Cookie', session()).send({ sendAt: inMinutes(10), confirm: true }).expect(403);
    expect(db.schedulesCreated).toBe(0);
  });

  it.each([
    [{ sendAt: 'tomorrow', confirm: true }],
    [{ sendAt: '2026-12-20', confirm: true }],
    [{ sendAt: inMinutes(10) }],
    [{ sendAt: inMinutes(10), confirm: false }],
    [{ sendAt: inMinutes(10), confirm: 'yes' }],
    [{ sendAt: inMinutes(10), confirm: true, extra: 1 }],
    [{ confirm: true }],
  ])('refuses a bad request: %j', async (body) => {
    await schedule(body).expect(400);
    expect(db.schedulesCreated).toBe(0);
    expect(fake.queue).toBeNull(); // the queue was not even touched
  });

  it('refuses a time that is too soon or too far away', async () => {
    const soon = await schedule({ sendAt: inMinutes(1), confirm: true }).expect(400);
    expect(soon.body.message).toMatch(/at least 2 minutes/);
    await schedule({ sendAt: inMinutes(-5), confirm: true }).expect(400);
    const far = await schedule({ sendAt: inMinutes(8 * 24 * 60), confirm: true }).expect(400);
    expect(far.body.message).toMatch(/within the next 7 days/);
    expect(db.schedulesCreated).toBe(0);
    expect(fake.jobs.size).toBe(0);
  });

  it('schedules the approved draft: freezes it and adds a job that carries only ids', async () => {
    const res = await schedule().expect(201);

    expect(res.body.data.schedule).toMatchObject({ status: 'scheduled', outcome: null, canCancel: true, draftVersion: 2 });
    // never the internal run id, the ids or any text
    expect(JSON.stringify(res.body)).not.toMatch(/runId|asha@example|Hello Asha|507f1f77/);

    expect(db.schedule.status).toBe('scheduled');
    expect(db.draft.status).toBe('scheduled');
    expect(db.outreach.stage).toBe('scheduled');

    expect(fake.queue.add).toHaveBeenCalledTimes(1);
    const [name, data, opts] = fake.queue.add.mock.calls[0];
    expect(name).toBe('send');
    expect(data).toEqual({ scheduleId: SCHEDULE, runId: db.schedule.runId });
    expect(opts.jobId).toBe(`send_${db.schedule.runId}`);
    expect(opts.delay).toBeGreaterThan(9.9 * MINUTE);
    expect(opts.delay).toBeLessThanOrEqual(10 * MINUTE);

    // scheduling sends nothing, ever
    expect(gmailCalls).toHaveLength(0);
    expect(db.message).toBeNull();
  });

  it('checks the queue first and changes nothing if it cannot take jobs', async () => {
    fake.readyError = new Error('Connection is closed.');
    const res = await schedule().expect(503);

    expect(res.body.message).toMatch(/not available/);
    expect(order).toEqual([]);
    expect(fake.queue.add).not.toHaveBeenCalled();
    expect(db.draft.status).toBe('approved');
  });

  it('undoes everything if the queue refuses the job at the last moment', async () => {
    fake.addError = new Error('Stream is not writeable');
    await schedule().expect(503);

    expect(db.schedule.status).toBe('cancelled');
    expect(db.draft.status).toBe('approved');
    expect(db.outreach.stage).toBe('approved');
    expect(fake.jobs.size).toBe(0);
  });

  it('says so when no Redis is set up at all', async () => {
    // (the queue module reads the setting once; here the queue is simulated as unusable)
    fake.readyError = new Error('Connection is closed.');
    const res = await schedule().expect(503);
    expect(res.body.success).toBe(false);
  });

  it.each([
    ['the draft is not approved', () => { db.draft = approvedDraft({ status: 'under-review' }); }, /not approved/],
    ['the person is on Do Not Contact', () => { onList = [{ emailHash: hashEmail('asha@example.com') }]; }, /Do Not Contact/],
    ['the text changed after approval', () => { db.draft.body = 'Different'; }, /has changed/],
    ['Gmail is not connected', () => { db.account = null; }, /Connect Gmail first/],
    ['the campaign is paused', () => { db.campaign.status = 'paused'; }, /campaign is paused/],
    ['the person was already emailed', () => { db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', status: 'sent', events: [] }); }, /already been emailed/],
    ['the last attempt is unknown', () => { db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', status: 'unknown', events: [] }); }, /may or may not/],
  ])('refuses when %s, and changes nothing', async (name, change, expected) => {
    change();
    const res = await schedule().expect(409);

    expect(JSON.stringify(res.body)).toMatch(expected);
    expect(db.schedulesCreated).toBe(0);
    expect(fake.jobs.size).toBe(0);
    expect(order).toEqual([]);
  });

  it('refuses a second schedule for the same person', async () => {
    scheduledState();
    db.draft = approvedDraft(); // even if someone brought the draft back to approved by hand
    db.outreach.stage = 'approved';

    const res = await schedule().expect(409);
    expect(res.body.message).toMatch(/already has a scheduled or running send/);
    expect(fake.jobs.size).toBe(0);
    expect(db.draft.status).toBe('approved');
  });

  it('gives up cleanly if the draft changed while scheduling', async () => {
    Draft.findOneAndUpdate.mockImplementation(async () => null); // the draft moved on meanwhile
    const res = await schedule().expect(409);

    expect(res.body.message).toMatch(/changed while you were scheduling/);
    expect(db.schedule.status).toBe('cancelled');
    expect(fake.jobs.size).toBe(0);
  });

  it('reuses the row of a cancelled schedule and keeps its history', async () => {
    db.schedule = row({ status: 'cancelled', runId: 'old-run', events: [{ status: 'cancelled', at: new Date(), note: 'you cancelled it' }] });

    await schedule().expect(201);

    expect(db.schedulesCreated).toBe(0); // no new row
    expect(db.schedule.status).toBe('scheduled');
    expect(db.schedule.runId).not.toBe('old-run'); // a new run: an old job can never send this one
    expect(db.schedule.events.map((e) => e.status)).toEqual(['cancelled', 'scheduled']);
  });

  it('does not reuse a schedule that is still waiting or running', async () => {
    for (const status of ['scheduled', 'running']) {
      db.schedule = row({ status });
      await schedule().expect(409);
    }
  });
});

// ---------------------------------------------------------------- reading and cancelling

describe('GET and DELETE schedule', () => {
  it('needs a login', async () => {
    await request(app).get(`${BASE}/schedule`).expect(401);
    await request(app).delete(`${BASE}/schedule`).set(H).expect(401);
  });

  it('answers null when nothing is scheduled', async () => {
    const res = await read().expect(200);
    expect(res.body.data.schedule).toBeNull();
  });

  it('shows the schedule without internal ids', async () => {
    scheduledState({ sendAt: new Date('2026-12-20T04:00:00Z') });
    const res = await read().expect(200);

    expect(res.body.data.schedule).toMatchObject({ status: 'scheduled', sendAt: '2026-12-20T04:00:00.000Z', canCancel: true });
    expect(JSON.stringify(res.body)).not.toMatch(/runId|run-1/);
  });

  it('cancels a waiting schedule, hands the draft back and removes the job', async () => {
    await schedule().expect(201);
    const runId = db.schedule.runId;
    expect(fake.jobs.has(`send_${runId}`)).toBe(true);

    const res = await cancel().expect(200);

    expect(res.body.data.schedule).toMatchObject({ status: 'cancelled', canCancel: false });
    expect(db.draft.status).toBe('approved');
    expect(db.outreach.stage).toBe('approved');
    expect(fake.jobs.has(`send_${runId}`)).toBe(false);
  });

  it('still cancels when the job cannot be removed from Redis', async () => {
    await schedule().expect(201);
    fake.removeError = new Error('lock held');

    await cancel().expect(200);
    expect(db.schedule.status).toBe('cancelled');
  });

  it('a cancelled schedule can no longer send, even if its job fires', async () => {
    await schedule().expect(201);
    const { scheduleId, runId } = fake.queue.add.mock.calls[0][1];
    await cancel().expect(200);

    const result = await processSendJob(job({ scheduleId, runId }));

    expect(result).toEqual({ skipped: 'not scheduled' });
    expect(gmailCalls).toHaveLength(0);
  });

  it.each([
    ['running', /being sent right now/],
    ['done', /schedule is done/],
    ['cancelled', /schedule is cancelled/],
    ['missed', /schedule is missed/],
  ])('cannot cancel a schedule that is %s', async (status, message) => {
    scheduledState({ status });
    const res = await cancel().expect(409);
    expect(res.body.message).toMatch(message);
  });

  it('is 404 when the person has no schedule', async () => {
    await cancel().expect(404);
  });

  it('puts a draft back to approved when a cancelled schedule left it frozen', async () => {
    db.schedule = row({ status: 'cancelled' });
    db.draft = approvedDraft({ status: 'scheduled' });
    db.outreach.stage = 'scheduled';

    await read().expect(200);

    expect(db.draft.status).toBe('approved');
    expect(db.outreach.stage).toBe('approved');
  });

  it('leaves a waiting schedule alone when reading it', async () => {
    scheduledState();
    await read().expect(200);
    expect(order).toEqual([]);
    expect(db.draft.status).toBe('scheduled');
  });
});

// ---------------------------------------------------------------- the worker sends

describe('the worker sends a scheduled email', () => {
  it('sends it once, with the same checks and record as a normal send', async () => {
    scheduledState();

    const result = await processSendJob(job());

    expect(result).toEqual({ outcome: 'sent' });
    expect(gmailCalls).toHaveLength(1);
    expect(gmailCalls[0].url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(db.message).toMatchObject({ status: 'sent', to: 'asha@example.com', gmailMessageId: 'gm-1' });
    expect(db.schedule).toMatchObject({ status: 'done', outcome: 'sent' });
    expect(db.draft.status).toBe('sent');
    expect(db.outreach.stage).toBe('sent');
    // the send slot is taken BEFORE Gmail is called
    expect(order.indexOf('claimed')).toBeLessThan(order.indexOf('gmail'));
  });

  it('does nothing if the same reminder arrives twice', async () => {
    scheduledState();

    await processSendJob(job());
    const again = await processSendJob(job());

    expect(again).toEqual({ skipped: 'not scheduled' });
    expect(gmailCalls).toHaveLength(1);
  });

  it('ignores a reminder from an old run, a bad run id, or a missing schedule', async () => {
    scheduledState();
    expect(await processSendJob(job({ scheduleId: SCHEDULE, runId: 'old-run' }))).toEqual({ skipped: 'not scheduled' });

    db.schedule = null;
    expect(await processSendJob(job())).toEqual({ skipped: 'not scheduled' });
    expect(gmailCalls).toHaveLength(0);
  });

  it('refuses a job without proper ids', async () => {
    await expect(processSendJob(job({}))).rejects.toThrow(/scheduleId and a runId/);
    await expect(processSendJob(job({ scheduleId: 'nope', runId: 'x' }))).rejects.toThrow(/scheduleId and a runId/);
    await expect(processSendJob({ name: 'send' })).rejects.toThrow(/scheduleId and a runId/);
  });

  it.each([
    ['the person was put on Do Not Contact', () => { onList = [{ emailHash: hashEmail('asha@example.com') }]; }, /Do Not Contact/],
    ['the contact was archived', () => { db.contact.status = 'archived'; }, /archived/],
    ['the contact was deleted', () => { db.contact = null; }, /contact was deleted/],
    ['the text changed after approval', () => { db.draft.body = 'Edited later'; }, /has changed/],
    ['the contact email changed', () => { db.contact.email = 'new@example.com'; }, /has changed/],
    ['a newer draft version exists', () => { db.newestVersion = 3; }, /newest version/],
    ['the campaign was paused', () => { db.campaign.status = 'paused'; }, /campaign is paused/],
    ['Gmail was disconnected', () => { db.account = null; }, /Connect Gmail first/],
    ['Gmail access ended', () => { db.account.status = 'needs-reconnect'; }, /Reconnect Gmail/],
    ['the person is no longer at the scheduled stage', () => { db.outreach.stage = 'drafted'; }, /no longer at the scheduled stage/],
    ['the draft is no longer scheduled', () => { db.draft = approvedDraft({ status: 'under-review' }); }, /no longer scheduled/],
    ['the person was already emailed another way', () => { db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', status: 'sent', events: [] }); }, /already been emailed/],
  ])('is stopped when %s: nothing is sent, the draft is handed back', async (name, change, expected) => {
    scheduledState();
    change();

    const result = await processSendJob(job());

    expect(result).toEqual({ outcome: 'blocked' });
    expect(gmailCalls).toHaveLength(0);
    expect(db.schedule.status).toBe('done');
    expect(db.schedule.outcome).toBe('blocked');
    expect(db.schedule.note).toMatch(expected);
    // the user can see and fix it: the draft is "approved" again, not frozen
    if (db.draft.status !== 'under-review') expect(db.draft.status).toBe('approved');
  });

  it('is stopped when the schedule belongs to another version of the draft', async () => {
    scheduledState({ draftVersion: 1 });
    const result = await processSendJob(job());
    expect(result).toEqual({ outcome: 'blocked' });
    expect(gmailCalls).toHaveLength(0);
  });

  it('records a clear refusal by Gmail and never tries again by itself', async () => {
    scheduledState();
    gmailAnswer = () => reply({ error: { errors: [{ reason: 'forbidden' }] } }, 403);

    const result = await processSendJob(job());

    expect(result).toEqual({ outcome: 'refused' });
    expect(db.message.status).toBe('failed');
    expect(db.schedule).toMatchObject({ status: 'done', outcome: 'refused' });
    expect(db.draft.status).toBe('approved'); // the user decides what to do next

    await processSendJob(job()); // the same reminder again
    expect(gmailCalls).toHaveLength(1); // still one call
  });

  it('records an unclear result as unknown, hands the draft back and never retries', async () => {
    scheduledState();
    gmailAnswer = () => {
      throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    };

    const result = await processSendJob(job());

    expect(result).toEqual({ outcome: 'unknown' });
    expect(db.message.status).toBe('unknown');
    expect(db.schedule).toMatchObject({ status: 'done', outcome: 'unknown' });
    expect(db.draft.status).toBe('approved');

    // a later schedule for this person is blocked until the user has checked the Sent folder
    db.schedule = null;
    await request(app).post(`${BASE}/drafts/${DRAFT}/schedule`).set('Cookie', session()).set(H)
      .send({ sendAt: inMinutes(10), confirm: true }).expect(409);
    expect(gmailCalls).toHaveLength(1);
  });

  it('treats a 5xx answer as unknown too', async () => {
    scheduledState();
    gmailAnswer = () => reply({ error: {} }, 503);
    expect(await processSendJob(job())).toEqual({ outcome: 'unknown' });
  });

  it('sends nothing and marks the problem when something unexpected happens before the send slot', async () => {
    scheduledState();
    Message.create.mockImplementation(async () => {
      throw new Error('database down');
    });

    const result = await processSendJob(job());

    expect(result).toEqual({ outcome: 'blocked' });
    expect(gmailCalls).toHaveLength(0);
    expect(db.schedule).toMatchObject({ status: 'done', outcome: 'blocked' });
    expect(db.draft.status).toBe('approved');
  });

  it('hands a reminder that came too early back to the schedule', async () => {
    scheduledState({ sendAt: new Date(Date.now() + 10 * MINUTE) });

    const result = await processSendJob(job());

    expect(result).toEqual({ skipped: 'too early' });
    expect(db.schedule.status).toBe('scheduled');
    expect(gmailCalls).toHaveLength(0);
  });

  it('does not send an email that is more than an hour late', async () => {
    scheduledState({ sendAt: new Date(Date.now() - LATE_LIMIT_MS - MINUTE) });

    const result = await processSendJob(job());

    expect(result).toEqual({ skipped: 'missed' });
    expect(db.schedule.status).toBe('missed');
    expect(db.draft.status).toBe('approved');
    expect(gmailCalls).toHaveLength(0);
  });

  it('still sends an email that is a little late', async () => {
    scheduledState({ sendAt: new Date(Date.now() - 20 * MINUTE) });
    expect(await processSendJob(job())).toEqual({ outcome: 'sent' });
  });

  it('only one of two workers can claim the same schedule', async () => {
    scheduledState();
    const results = await Promise.all([processSendJob(job()), processSendJob(job())]);
    expect(results.filter((r) => r.outcome === 'sent')).toHaveLength(1);
    expect(gmailCalls).toHaveLength(1);
  });
});

// ---------------------------------------------------------------- rebuilding the queue from MongoDB

describe('reconcileSchedules', () => {
  const claimTimeout = () => new Date(Date.now() - STUCK_RUNNING_MS - MINUTE);

  it('adds the job again when Redis lost it', async () => {
    scheduledState({ sendAt: new Date(Date.now() + 30 * MINUTE) });

    const summary = await reconcileSchedules();

    expect(summary).toMatchObject({ requeued: 1, missed: 0, settled: 0, errors: 0 });
    const added = fake.jobs.get('send_run-1');
    expect(added.data).toEqual({ scheduleId: SCHEDULE, runId: 'run-1' });
    expect(added.opts.delay).toBeGreaterThan(29 * MINUTE);
  });

  it('leaves a schedule alone when its job is already there', async () => {
    scheduledState({ sendAt: new Date(Date.now() + 30 * MINUTE) });
    await reconcileSchedules();
    fake.queue.add.mockClear();

    const summary = await reconcileSchedules();

    expect(summary.requeued).toBe(0);
    expect(fake.queue.add).not.toHaveBeenCalled();
  });

  it('replaces a finished or failed job when the schedule still waits', async () => {
    scheduledState({ sendAt: new Date(Date.now() + 30 * MINUTE) });
    await reconcileSchedules();
    const old = fake.jobs.get('send_run-1');
    old.state = 'completed'; // it fired early and skipped

    const summary = await reconcileSchedules();

    expect(summary.requeued).toBe(1);
    expect(old.remove).toHaveBeenCalled();
    expect(fake.jobs.get('send_run-1')).not.toBe(old);
  });

  it('sends a schedule that was only a little late when the worker starts', async () => {
    scheduledState({ sendAt: new Date(Date.now() - 10 * MINUTE) });

    expect((await reconcileSchedules()).requeued).toBe(1);
    expect(fake.jobs.get('send_run-1').opts.delay).toBe(0); // due now
  });

  it('marks a schedule that is over an hour late as missed and sends nothing', async () => {
    scheduledState({ sendAt: new Date(Date.now() - LATE_LIMIT_MS - MINUTE) });

    const summary = await reconcileSchedules();

    expect(summary.missed).toBe(1);
    expect(db.schedule.status).toBe('missed');
    expect(db.draft.status).toBe('approved');
    expect(fake.jobs.size).toBe(0);
    expect(gmailCalls).toHaveLength(0);
  });

  it.each([
    ['sent', { status: 'sent', sentAt: new Date() }, 'sent'],
    ['sending', { status: 'sending' }, 'unknown'],
    ['unknown', { status: 'unknown' }, 'unknown'],
    ['failed this run', { status: 'failed' }, 'refused'],
  ])('settles a stuck schedule from the send record (%s)', async (name, message, outcome) => {
    scheduledState({ status: 'running', startedAt: claimTimeout() });
    db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', user: USER, outreach: OUTREACH, draft: DRAFT, events: [], ...message, updatedAt: new Date() });

    const summary = await reconcileSchedules();

    expect(summary.settled).toBe(1);
    expect(db.schedule).toMatchObject({ status: 'done', outcome });
    expect(db.draft.status).toBe(outcome === 'sent' ? 'sent' : 'approved');
    expect(gmailCalls).toHaveLength(0); // settling never sends
  });

  it('settles a stuck schedule with no send record as "blocked": nothing was sent', async () => {
    scheduledState({ status: 'running', startedAt: claimTimeout() });
    await reconcileSchedules();
    expect(db.schedule).toMatchObject({ status: 'done', outcome: 'blocked' });
    expect(db.draft.status).toBe('approved');
  });

  it('does not take an old refusal for this run', async () => {
    scheduledState({ status: 'running', startedAt: claimTimeout() });
    db.message = Message.hydrate({
      _id: '507f1f77bcf86cd799439bbb', user: USER, outreach: OUTREACH, status: 'failed', events: [],
      updatedAt: new Date(Date.now() - 24 * 60 * MINUTE), // an attempt from yesterday
    });

    await reconcileSchedules();
    expect(db.schedule.outcome).toBe('blocked');
  });

  it('leaves a schedule that is running right now alone', async () => {
    scheduledState({ status: 'running', startedAt: new Date() });
    const summary = await reconcileSchedules();
    expect(summary.settled).toBe(0);
    expect(db.schedule.status).toBe('running');
  });

  it('counts a problem and keeps going when Redis fails', async () => {
    scheduledState({ sendAt: new Date(Date.now() + 30 * MINUTE) });
    fake.readyError = new Error('Connection is closed.');
    fake.addError = new Error('Connection is closed.');

    const summary = await reconcileSchedules();

    expect(summary.errors).toBe(1);
    expect(db.schedule.status).toBe('scheduled'); // untouched: the next check tries again
  });
});

// ------------------------------------------------- sending hours and daily limit (Step 31)

// Mon to Fri, 09:00 to 18:00 in Kolkata, 20 a day
const OFFICE = { timeZone: 'Asia/Kolkata', days: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '18:00', dailyLimit: 20, minGapMinutes: 0 };
const useSettings = (settings) => jest.spyOn(SendSettings, 'findOne').mockImplementation(async () => settings);

// The first moment from 10 minutes ahead onward (stepping 15 minutes, within 7 days) that is a given weekday
// at a given Kolkata wall-clock time
function kolkataMoment(weekday, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const step = 15 * MINUTE;
  const first = Math.ceil((Date.now() + 10 * MINUTE) / step) * step; // on a quarter hour
  for (let t = first; t < Date.now() + 7 * 24 * 60 * MINUTE - step; t += step) {
    const p = zonedParts(new Date(t), 'Asia/Kolkata');
    if (p.weekday === weekday && p.minute === h * 60 + m) return new Date(t);
  }
  throw new Error('no such moment in the next 7 days');
}

describe('sending hours when scheduling', () => {
  it('accepts a time inside the hours', async () => {
    useSettings(OFFICE);
    await schedule({ sendAt: kolkataMoment(2, '11:00').toISOString(), confirm: true }).expect(201);
    expect(db.schedulesCreated).toBe(1);
  });

  it.each([
    ['on a day that is not allowed', 0, '11:00'],
    ['before the start time', 2, '08:45'],
    ['exactly at the end time', 2, '18:00'],
    ['after the end time', 3, '21:30'],
  ])('refuses a time %s, and changes nothing', async (_label, weekday, hhmm) => {
    useSettings(OFFICE);
    const res = await schedule({ sendAt: kolkataMoment(weekday, hhmm).toISOString(), confirm: true }).expect(409);
    expect(res.body.errors[0].message).toMatch(/outside your sending hours \(Monday to Friday, 09:00 to 18:00 \(Asia\/Kolkata\)\)/);
    expect(db.schedulesCreated).toBe(0);
    expect(fake.jobs.size).toBe(0);
    expect(db.draft.status).toBe('approved');
  });

  it('accepts the last minute before the end time', async () => {
    useSettings(OFFICE);
    await schedule({ sendAt: kolkataMoment(2, '17:45').toISOString(), confirm: true }).expect(201);
  });
});

describe('daily limit when scheduling', () => {
  it('refuses when the day is already full of sent emails', async () => {
    useSettings({ ...OFFICE, days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00', dailyLimit: 5 });
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 5);
    const res = await schedule().expect(409);
    expect(res.body.errors[0].message).toMatch(/daily limit of 5 emails is reached for that day \(5 sent\)/);
    expect(db.schedulesCreated).toBe(0);
  });

  it('counts emails other people are scheduled for that day, but not this person', async () => {
    useSettings({ ...OFFICE, days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00', dailyLimit: 5 });
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 2);
    const planned = jest.spyOn(Schedule, 'countDocuments').mockImplementation(async () => 3);
    const res = await schedule().expect(409);
    expect(res.body.errors[0].message).toMatch(/\(2 sent, 3 already scheduled\)/);

    const filter = planned.mock.calls[0][0];
    expect(filter.status).toEqual({ $in: ['scheduled', 'running'] });
    expect(filter.outreach).toEqual({ $ne: db.outreach._id });
    expect(filter.sendAt.$gte).toBeInstanceOf(Date);
    expect(filter.sendAt.$lt.getTime() - filter.sendAt.$gte.getTime()).toBeLessThanOrEqual(25 * 60 * MINUTE);
  });

  it('allows the last place of the day', async () => {
    useSettings({ ...OFFICE, days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00', dailyLimit: 5 });
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 2);
    jest.spyOn(Schedule, 'countDocuments').mockImplementation(async () => 2);
    await schedule().expect(201);
  });
});

describe('sending hours and daily limit when the worker sends', () => {
  it('sends nothing outside the hours, and hands the draft back', async () => {
    scheduledState();
    const today = zonedParts(new Date(), 'UTC').weekday;
    useSettings({ ...OFFICE, timeZone: 'UTC', days: [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== today) });

    const result = await processSendJob(job());

    expect(result).toEqual({ outcome: 'blocked' });
    expect(gmailCalls).toHaveLength(0);
    expect(db.schedule).toMatchObject({ status: 'done', outcome: 'blocked' });
    expect(db.schedule.note).toMatch(/outside your sending hours/);
    expect(db.draft.status).toBe('approved');
  });

  it('sends nothing when the day is full', async () => {
    scheduledState();
    useSettings({ ...OFFICE, days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00', dailyLimit: 3 });
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 3);

    const result = await processSendJob(job());

    expect(result).toEqual({ outcome: 'blocked' });
    expect(gmailCalls).toHaveLength(0);
    expect(db.schedule.note).toMatch(/daily limit of 3/);
  });

  it('does not count scheduled emails when the worker sends right now', async () => {
    scheduledState();
    useSettings({ ...OFFICE, days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00', dailyLimit: 3 });
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 2);
    const planned = jest.spyOn(Schedule, 'countDocuments').mockImplementation(async () => 9);

    expect(await processSendJob(job())).toEqual({ outcome: 'sent' });
    expect(planned).not.toHaveBeenCalled();
  });
});

describe('gap between emails (Step 32)', () => {
  const GAP = { ...OFFICE, days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00', minGapMinutes: 5 };

  it('refuses a time too close to another scheduled or sent email, and changes nothing', async () => {
    useSettings(GAP);
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 0);
    jest.spyOn(Schedule, 'countDocuments').mockImplementation(async (filter) => (filter.sendAt?.$gt ? 1 : 0));
    const res = await schedule().expect(409);
    expect(res.body.errors[0].message).toMatch(/within 5 minutes of that time/);
    expect(db.schedulesCreated).toBe(0);
    expect(db.draft.status).toBe('approved');
  });

  it('asks for exactly the gap on both sides of the chosen time', async () => {
    useSettings(GAP);
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 0);
    const planned = jest.spyOn(Schedule, 'countDocuments').mockImplementation(async () => 0);
    const sendAt = new Date(Date.now() + 3 * 60 * MINUTE);
    await schedule({ sendAt: sendAt.toISOString(), confirm: true }).expect(201);
    const near = planned.mock.calls.map(([filter]) => filter).find((filter) => filter.sendAt?.$gt);
    expect(near.sendAt.$gt.getTime()).toBe(sendAt.getTime() - 5 * MINUTE);
    expect(near.sendAt.$lt.getTime()).toBe(sendAt.getTime() + 5 * MINUTE);
  });

  it('is switched off with a gap of 0', async () => {
    useSettings({ ...GAP, minGapMinutes: 0 });
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 0);
    const planned = jest.spyOn(Schedule, 'countDocuments').mockImplementation(async () => 9);
    await schedule().expect(201);
    expect(planned.mock.calls.some(([filter]) => filter.sendAt?.$gt)).toBe(false);
  });

  it('makes the worker send nothing when an email went out a moment ago', async () => {
    scheduledState();
    useSettings(GAP);
    jest.spyOn(Message, 'countDocuments').mockImplementation(async (filter) => (filter.createdAt?.$gt ? 1 : 0));
    const result = await processSendJob(job());
    expect(result).toEqual({ outcome: 'blocked' });
    expect(gmailCalls).toHaveLength(0);
    expect(db.schedule.note).toMatch(/went out less than 5 minutes ago/);
    expect(db.draft.status).toBe('approved');
  });

  it('gives the worker one minute of slack: it looks 4 minutes back for a gap of 5', async () => {
    scheduledState();
    useSettings(GAP);
    const counted = jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 0);
    const planned = jest.spyOn(Schedule, 'countDocuments').mockImplementation(async () => 9);
    expect(await processSendJob(job())).toEqual({ outcome: 'sent' });
    const filter = counted.mock.calls.map(([f]) => f).find((f) => f.createdAt?.$gt);
    expect(filter.createdAt.$lt.getTime() - filter.createdAt.$gt.getTime()).toBe(8 * MINUTE);
    expect(planned).not.toHaveBeenCalled();
  });
});
