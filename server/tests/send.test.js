import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { Contact } from '../src/models/Contact.js';
import { Draft } from '../src/models/Draft.js';
import { GmailAccount } from '../src/models/GmailAccount.js';
import { Message } from '../src/models/Message.js';
import { Outreach } from '../src/models/Outreach.js';
import { Resume } from '../src/models/Resume.js';
import { SendSettings } from '../src/models/SendSettings.js';
import { OPT_OUT_LINE, withOptOut } from '../src/utils/optOut.js';
import { Suppression } from '../src/models/Suppression.js';
import { User } from '../src/models/User.js';
import { sendLimiter } from '../src/middleware/rateLimit.js';
import { approvalHash } from '../src/utils/approvalHash.js';
import { encryptToken } from '../src/utils/tokenCrypto.js';
import { hashEmail } from '../src/services/suppression.service.js';

const USER = '507f1f77bcf86cd799439011';
const CAMPAIGN = '507f1f77bcf86cd799439044';
const OUTREACH = '507f1f77bcf86cd799439055';
const CONTACT = '507f1f77bcf86cd799439031';
const DRAFT = '507f1f77bcf86cd799439066';
const RESUME = '507f1f77bcf86cd799439077';
const BASE = `/api/campaigns/${CAMPAIGN}/outreach/${OUTREACH}/drafts/${DRAFT}`;
const H = { 'X-ReachFlow-Client': 'web' };
const SEND = 'https://www.googleapis.com/auth/gmail.send';

const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

let db; // the fake database
let order; // what happened, in order
let gmailCalls; // what was sent to Gmail
let gmailAnswer; // what Gmail says: a function returning a Response, or throwing
let onList;

// Anything the code awaits, with .select() and .sort() allowed
const chain = (value) => {
  const q = Object.assign(Promise.resolve(value), { select: () => q, sort: () => q });
  return q;
};

function approvedDraft(overrides = {}) {
  return Draft.hydrate({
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
}

beforeEach(async () => {
  await sendLimiter.resetKey(USER); // every test starts with a fresh allowance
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

  // Draft.findOne is used twice: by id, and for "the newest version"
  jest.spyOn(Draft, 'findOne').mockImplementation((filter) =>
    chain(filter._id ? db.draft : { version: db.newestVersion })
  );
  jest.spyOn(Draft, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    order.push('draft-updated');
    db.draftUpdate = update;
    return db.draft;
  });
  jest.spyOn(Outreach, 'updateOne').mockImplementation(async (filter, update) => {
    order.push('stage-updated');
    db.stageUpdate = update;
    return {};
  });

  jest.spyOn(Message, 'findOne').mockImplementation(() => chain(db.message));
  jest.spyOn(Message, 'create').mockImplementation(async (doc) => {
    if (db.message) throw Object.assign(new Error('duplicate'), { code: 11000 });
    order.push('claimed');
    db.created = doc;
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

  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).includes('oauth2.googleapis.com/token')) {
      order.push('token');
      return reply({ access_token: 'at-123', expires_in: 3599 });
    }
    order.push('gmail');
    gmailCalls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return gmailAnswer();
  });
});

afterEach(() => jest.restoreAllMocks());

const session = () => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER, expiresIn: 60 })}`;
const preview = () => request(app).get(`${BASE}/send-preview`).set('Cookie', session());
const send = (body = { confirm: true }) =>
  request(app).post(`${BASE}/send`).set('Cookie', session()).set(H).send(body);
const rawMime = () => Buffer.from(gmailCalls[0].body.raw, 'base64url').toString('utf8');

describe('GET send-preview', () => {
  it('needs a login', async () => {
    await request(app).get(`${BASE}/send-preview`).expect(401);
  });

  it('says what would be sent and that it is ready', async () => {
    const res = await preview().expect(200);

    expect(res.body.data.preview).toEqual({
      ready: true,
      problems: [],
      from: 'me@gmail.com',
      to: 'asha@example.com',
      subject: 'Hello Asha',
      body: `${db.draft.body}\n\n--\n${OPT_OUT_LINE}`,
      attachment: { fileName: 'Mayank-Resume.pdf', size: 1234 },
      previousAttempt: null,
    });
    expect(fetch).not.toHaveBeenCalled(); // reading never contacts Google
  });

  it('shows no attachment when the campaign has no resume', async () => {
    db.campaign.resume = null;
    db.draft = approvedDraft({
      approval: { hash: approvalHash({ email: 'asha@example.com', subject: 'Hello Asha', body: db.draft.body, resumeId: null }), approvedAt: new Date() },
    });
    db.resume = null;

    const res = await preview().expect(200);
    expect(res.body.data.preview.attachment).toBeNull();
    expect(res.body.data.preview.ready).toBe(true);
  });

  it.each([
    ['the campaign is not active', () => { db.campaign.status = 'paused'; }, /campaign is paused/],
    ['the person is not at the approved stage', () => { db.outreach.stage = 'drafted'; }, /not at the approved stage/],
    ['it is not the newest version', () => { db.newestVersion = 3; }, /newest version/],
    ['the draft is not approved', () => { db.draft = approvedDraft({ status: 'under-review' }); }, /not approved/],
    ['the contact is archived', () => { db.contact.status = 'archived'; }, /archived/],
    ['the contact was deleted', () => { db.contact = null; }, /contact was deleted/],
    ['the person is on Do Not Contact', () => { onList = [{ emailHash: hashEmail('asha@example.com') }]; }, /Do Not Contact/],
    ['the email address changed after approval', () => { db.contact.email = 'other@example.com'; }, /has changed/],
    ['the text changed after approval', () => { db.draft.body = 'Different text'; }, /has changed/],
    ['the resume changed after approval', () => { db.campaign.resume = '507f1f77bcf86cd799439078'; }, /has changed/],
    ['there is still placeholder text', () => { db.draft = approvedDraft({ body: 'Hi [Name]' }); }, /placeholder/],
    ['the subject has a line break', () => { db.draft = approvedDraft({ subject: 'Hi\nBcc: x@y.com' }); }, /line break/],
    ['Gmail is not connected', () => { db.account = null; }, /Connect Gmail first/],
    ['Gmail access ended', () => { db.account.status = 'needs-reconnect'; }, /Reconnect Gmail/],
    ['the send permission is missing', () => { db.account.scopes = ['openid']; }, /permission to send is missing/],
    ['the resume no longer exists', () => { db.resume = null; }, /resume .* no longer exists/],
    ['the person was already emailed', () => { db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', status: 'sent', events: [] }); }, /already been emailed/],
    ['the last attempt has an unknown outcome', () => { db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', status: 'unknown', events: [] }); }, /may or may not have been sent/],
    ['a send is in progress', () => { db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', status: 'sending', events: [] }); }, /in progress/],
  ])('is not ready when %s', async (name, change, expected) => {
    change();
    const res = await preview().expect(200);

    expect(res.body.data.preview.ready).toBe(false);
    expect(res.body.data.preview.problems.join(' ')).toMatch(expected);
  });

  it('stays ready after a clear refusal, and shows what happened', async () => {
    db.message = Message.hydrate({ _id: '507f1f77bcf86cd799439bbb', status: 'failed', events: [{ status: 'failed', at: new Date('2026-12-14T10:00:00Z'), note: 'refused by Gmail (rateLimitExceeded)' }] });

    const res = await preview().expect(200);
    expect(res.body.data.preview.ready).toBe(true);
    expect(res.body.data.preview.previousAttempt.note).toContain('rateLimitExceeded');
  });

  it('is 404 for a campaign or draft that is not yours', async () => {
    db.campaign = null;
    await preview().expect(404);
  });
});

describe('POST send', () => {
  it('needs the client header', async () => {
    await request(app).post(`${BASE}/send`).set('Cookie', session()).send({ confirm: true }).expect(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([[{}], [{ confirm: false }], [{ confirm: 'yes' }], [{ confirm: true, extra: 1 }]])(
    'refuses a request without an explicit confirm: %j',
    async (body) => {
      await send(body).expect(400);
      expect(fetch).not.toHaveBeenCalled();
      expect(db.message).toBeNull();
    }
  );

  it('sends the approved email with the resume attached and records everything', async () => {
    const res = await send().expect(201);

    expect(res.body.data.sent).toMatchObject({ status: 'sent', to: 'asha@example.com', from: 'me@gmail.com', subject: 'Hello Asha', attachment: 'Mayank-Resume.pdf' });

    // exactly one call to Gmail, with the access token
    expect(gmailCalls).toHaveLength(1);
    expect(gmailCalls[0].url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(gmailCalls[0].headers.Authorization).toBe('Bearer at-123');

    const mime = rawMime();
    expect(mime).toContain('From: me@gmail.com');
    expect(mime).toContain('To: asha@example.com');
    expect(mime).toContain('Subject: Hello Asha');
    expect(mime).toContain('Hi Asha,');
    expect(mime.replace(/=\r?\n/g, '')).toContain("If you'd rather not hear from me again");
    expect(mime).toMatch(/Content-Type: application\/pdf/);
    expect(mime).toContain('Mayank-Resume.pdf');

    // the audit record
    expect(db.message.status).toBe('sent');
    expect(db.message.gmailMessageId).toBe('gm-1');
    expect(db.message.gmailThreadId).toBe('th-1');
    expect(db.message.to).toBe('asha@example.com');
    expect(db.message.approvalHash).toBe(db.draft.approval.hash);
    expect(db.message.draftVersion).toBe(2);
    expect(db.message.events.map((e) => e.status)).toEqual(['sending', 'sent']);

    // the draft and the person move on
    expect(db.draftUpdate.$set.status).toBe('sent');
    expect(db.draftUpdate.$push.statusHistory.status).toBe('sent');
    expect(db.stageUpdate.$set.stage).toBe('sent');
  });

  it('takes the send slot AFTER the token and BEFORE calling Gmail, and records the result last', async () => {
    await send().expect(201);
    expect(order).toEqual(['token', 'claimed', 'gmail', 'message-sent', 'draft-updated', 'stage-updated']);
  });

  it('puts the opt-out line once at the end, and the preview shows the same text', async () => {
    const shown = (await preview().expect(200)).body.data.preview.body;
    await send().expect(201);
    const mime = rawMime().replace(/=\r?\n/g, '').replace(/=2C/g, ',').replace(/=27/g, "'");
    expect(mime.split("just reply and let me know").length - 1).toBe(1);
    expect(shown.endsWith(OPT_OUT_LINE)).toBe(true);
    expect(mime).toContain('Thanks, Mayank');
  });

  it('does not change the stored draft or the approval', async () => {
    const before = db.draft.body;
    await send().expect(201);
    expect(db.draft.body).toBe(before);
    expect(db.message.approvalHash).toBe(db.draft.approval.hash);
  });

  it('sends no attachment when the campaign has no resume', async () => {
    db.campaign.resume = null;
    db.resume = null;
    db.draft = approvedDraft({
      approval: { hash: approvalHash({ email: 'asha@example.com', subject: 'Hello Asha', body: db.draft.body, resumeId: null }), approvedAt: new Date() },
    });

    await send().expect(201);
    expect(rawMime()).not.toContain('application/pdf');
  });

  it.each([
    ['the person is on Do Not Contact', () => { onList = [{ emailHash: hashEmail('asha@example.com') }]; }],
    ['the approval no longer matches', () => { db.draft.body = 'Edited after approval'; }],
    ['the draft is only under review', () => { db.draft = approvedDraft({ status: 'under-review' }); }],
    ['the draft is not the newest', () => { db.newestVersion = 3; }],
    ['Gmail is not connected', () => { db.account = null; }],
    ['the campaign is completed', () => { db.campaign.status = 'completed'; }],
    ['the subject has a line break', () => { db.draft = approvedDraft({ subject: 'Hi\r\nBcc: spy@example.com' }); }],
  ])('refuses to send when %s, without touching Gmail or claiming a slot', async (name, change) => {
    change();
    const res = await send().expect(409);

    expect(res.body.errors[0].field).toBe('problems');
    expect(fetch).not.toHaveBeenCalled();
    expect(db.message).toBeNull();
  });

  it('refuses a second send of a person who was already emailed', async () => {
    await send().expect(201);
    gmailCalls.length = 0;
    fetch.mockClear();

    const res = await send().expect(409);
    expect(JSON.stringify(res.body)).toContain('already been emailed');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('lets only one of two clicks at the same moment through', async () => {
    // Both requests pass the checks, then race for the send slot
    const real = Message.findOne.getMockImplementation();
    Message.findOne.mockImplementation(() => chain(null));
    const [a, b] = await Promise.all([send(), send()]);
    Message.findOne.mockImplementation(real);

    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(gmailCalls).toHaveLength(1);
  });

  it('does not take the slot if the Google permission cannot be refreshed', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    fetch.mockImplementation(async () => reply({ error: 'invalid_grant' }, 400));

    await send().expect(409);
    expect(db.message).toBeNull();
    log.mockRestore();
  });

  describe('when Gmail answers', () => {
    let log;
    beforeEach(() => {
      log = jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => log.mockRestore());

    it('marks a clear refusal as failed (safe to try again) and changes nothing else', async () => {
      gmailAnswer = () => reply({ error: { errors: [{ reason: 'forbidden' }] } }, 403);

      const res = await send().expect(502);

      expect(res.body.message).toContain('Nothing was sent');
      expect(db.message.status).toBe('failed');
      expect(order).not.toContain('draft-updated');
      expect(order).not.toContain('stage-updated');
    });

    it('explains Gmail rate limiting kindly', async () => {
      gmailAnswer = () => reply({ error: { errors: [{ reason: 'rateLimitExceeded' }] } }, 429);

      const res = await send().expect(502);
      expect(res.body.message).toContain('limiting sending');
      expect(db.message.status).toBe('failed');
    });

    it('allows a retry after a clear refusal, reusing the same record', async () => {
      gmailAnswer = () => reply({ error: { errors: [{ reason: 'forbidden' }] } }, 403);
      await send().expect(502);

      gmailAnswer = () => reply({ id: 'gm-2', threadId: 'th-2' });
      await send().expect(201);

      expect(db.message.status).toBe('sent');
      expect(db.message.gmailMessageId).toBe('gm-2');
      expect(db.message.events.map((e) => e.status)).toEqual(['sending', 'failed', 'sending', 'sent']);
    });

    it.each([
      ['the connection breaks', () => { throw new TypeError('fetch failed'); }],
      ['Gmail has a server error', () => reply({ error: { status: 'INTERNAL' } }, 500)],
      ['Gmail is unavailable', () => reply({}, 503)],
      ['the answer has no message id', () => reply({})],
    ])('marks the result UNKNOWN when %s, and never sends again by itself', async (name, answer) => {
      gmailAnswer = answer;

      const res = await send().expect(502);

      expect(res.body.message).toContain('may have been sent');
      expect(db.message.status).toBe('unknown');
      expect(gmailCalls.length).toBeLessThanOrEqual(1);
      // The draft stays approved and the person stays blocked
      expect(order).not.toContain('draft-updated');

      fetch.mockClear();
      const again = await send().expect(409);
      expect(JSON.stringify(again.body)).toContain('may or may not have been sent');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('treats a timeout as unknown, not as a failure', async () => {
      gmailAnswer = () => {
        throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
      };

      await send().expect(502);
      expect(db.message.status).toBe('unknown');
      expect(db.message.events.at(-1).note).toContain('timeout');
    });

    it('still reports success when the draft or stage update fails after sending', async () => {
      Draft.findOneAndUpdate.mockImplementation(async () => {
        throw new Error('database down');
      });

      const res = await send().expect(201);
      expect(res.body.data.sent.status).toBe('sent');
      expect(db.message.status).toBe('sent');
    });

    it('keeps the person blocked if the result cannot be recorded', async () => {
      const real = Message.findOneAndUpdate.getMockImplementation();
      // Only recording the result fails (it filters by _id); taking the slot still works
      Message.findOneAndUpdate.mockImplementation(async (filter, update) => {
        if (filter._id) throw new Error('database down');
        return real(filter, update);
      });

      await send().expect(201); // Gmail accepted it
      expect(db.message.status).toBe('sending'); // never "failed", so a retry is impossible
      Message.findOneAndUpdate.mockImplementation(real);

      fetch.mockClear();
      await send().expect(409);
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  it('never logs the text, address or tokens', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const out = jest.spyOn(console, 'log').mockImplementation(() => {});
    gmailAnswer = () => reply({ error: { errors: [{ reason: 'forbidden' }] } }, 403);

    await send().expect(502);

    const logged = JSON.stringify([...log.mock.calls, ...out.mock.calls]);
    for (const secret of ['asha@example.com', 'grateful', 'at-123', '1//refresh', 'Hello Asha']) {
      expect(logged).not.toContain(secret);
    }
    log.mockRestore();
    out.mockRestore();
  });
});

describe('send limit', () => {
  it('allows 20 send requests per person per 15 minutes, then answers 429', async () => {
    // Refused sends still count: the limit protects Gmail and the user's reputation
    onList = [{ emailHash: hashEmail('asha@example.com') }];

    for (let i = 0; i < 20; i += 1) await send().expect(409);
    await send().expect(429);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('withOptOut', () => {
  it('adds the line after a separator', () => {
    expect(withOptOut('Hello\n')).toBe(`Hello\n\n--\n${OPT_OUT_LINE}`);
  });
  it('does not add it twice', () => {
    const once = withOptOut('Hello');
    expect(withOptOut(once)).toBe(once);
  });
  it('copes with an empty body', () => {
    expect(withOptOut(undefined)).toBe(`\n\n--\n${OPT_OUT_LINE}`);
  });
});

describe('daily limit and hours on a normal send (Step 31)', () => {
  const ALL_DAY = { timeZone: 'UTC', days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00', dailyLimit: 3, minGapMinutes: 0 };

  it('shows the limit in the preview and refuses to send when today is full', async () => {
    jest.spyOn(SendSettings, 'findOne').mockImplementation(async () => ALL_DAY);
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 3);

    const res = await preview().expect(200);
    expect(res.body.data.preview.ready).toBe(false);
    expect(res.body.data.preview.problems.join(' ')).toMatch(/daily limit of 3 emails is reached for today \(3 sent\)/);

    await send().expect(409);
    expect(gmailCalls).toHaveLength(0);
  });

  it('sends when there is still room', async () => {
    jest.spyOn(SendSettings, 'findOne').mockImplementation(async () => ALL_DAY);
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 2);
    await send().expect(201);
  });

  it('does not let a refused or unrelated message count: only sending, sent and unknown do', async () => {
    jest.spyOn(SendSettings, 'findOne').mockImplementation(async () => ALL_DAY);
    const counted = jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 0);
    await preview().expect(200);
    const filter = counted.mock.calls[0][0];
    expect(filter.status).toEqual({ $in: ['sending', 'sent', 'unknown'] });
    expect(filter.user).toBe(USER);
    expect(filter.createdAt.$lt.getTime() - filter.createdAt.$gte.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it('does not apply the sending hours to a click on Send now', async () => {
    jest.spyOn(SendSettings, 'findOne').mockImplementation(async () => ({ ...ALL_DAY, days: [], dailyLimit: 20 }));
    await send().expect(201);
  });
});

describe('gap between emails on a normal send (Step 32)', () => {
  const GAP = { timeZone: 'UTC', days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00', dailyLimit: 50, minGapMinutes: 10 };

  it('stops a second email sent right after the first, in the preview and on send', async () => {
    jest.spyOn(SendSettings, 'findOne').mockImplementation(async () => GAP);
    const counted = jest.spyOn(Message, 'countDocuments').mockImplementation(async (filter) => (filter.createdAt?.$gt ? 1 : 0));
    const res = await preview().expect(200);
    expect(res.body.data.preview.ready).toBe(false);
    expect(res.body.data.preview.problems.join(' ')).toMatch(/went out less than 10 minutes ago/);
    await send().expect(409);
    expect(gmailCalls).toHaveLength(0);
    const filter = counted.mock.calls.map(([f]) => f).find((f) => f.createdAt?.$gt);
    expect(filter.createdAt.$lt.getTime() - filter.createdAt.$gt.getTime()).toBe(20 * 60 * 1000);
  });

  it('sends when nothing went out recently', async () => {
    jest.spyOn(SendSettings, 'findOne').mockImplementation(async () => GAP);
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 0);
    await send().expect(201);
  });
});
