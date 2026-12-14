import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { Contact } from '../src/models/Contact.js';
import { Draft } from '../src/models/Draft.js';
import { Outreach } from '../src/models/Outreach.js';
import { Suppression } from '../src/models/Suppression.js';
import { User } from '../src/models/User.js';
import { approvalHash } from '../src/utils/approvalHash.js';
import { hashEmail } from '../src/services/suppression.service.js';

const USER_ID = '507f1f77bcf86cd799439011';
const CAMPAIGN_ID = '507f1f77bcf86cd799439044';
const OUTREACH_ID = '507f1f77bcf86cd799439055';
const CONTACT_ID = '507f1f77bcf86cd799439031';
const DRAFT_ID = '507f1f77bcf86cd799439066';
const RESUME_ID = '507f1f77bcf86cd799439099';
const BASE = `/api/campaigns/${CAMPAIGN_ID}/outreach/${OUTREACH_ID}/drafts`;
const DRAFT_URL = `${BASE}/${DRAFT_ID}`;
const STATUS_URL = `${DRAFT_URL}/status`;

const SUBJECT = 'Backend Intern role at Acme';
const BODY = 'Hi Asha,\n\nI am Mayank, a student at IIIT Tiruchirappalli. I would love your advice about the Backend Intern role at Acme.\n\nThanks,\nMayank Kumar';

let user;
let campaign;
let outreach;
let contact;
let current; // the draft the database holds
let newest; // what "newest version" lookups return
let onList;

const makeDraft = (overrides = {}) =>
  Draft.hydrate({
    _id: DRAFT_ID,
    user: USER_ID,
    outreach: OUTREACH_ID,
    campaign: CAMPAIGN_ID,
    contact: CONTACT_ID,
    version: 1,
    status: 'drafted',
    source: 'ai',
    subject: SUBJECT,
    body: BODY,
    warnings: [],
    statusHistory: [{ status: 'drafted', at: new Date('2026-12-13T10:00:00Z') }],
    ai: { model: 'm', factsUsed: [{ id: 'F1', text: 'x' }], missingInfo: [], unsupportedClaims: [], warnings: [] },
    ...overrides,
  });

beforeEach(() => {
  user = User.hydrate({
    _id: USER_ID,
    name: 'Test',
    email: 't@example.com',
    tokenVersion: 0,
    profile: { fullName: 'Mayank Kumar', college: 'IIIT Tiruchirappalli' },
  });
  campaign = Campaign.hydrate({
    _id: CAMPAIGN_ID,
    user: USER_ID,
    name: 'Backend',
    company: 'Acme',
    roleTitle: 'Backend Intern',
    status: 'active',
    resume: RESUME_ID,
  });
  outreach = Outreach.hydrate({ _id: OUTREACH_ID, user: USER_ID, campaign: CAMPAIGN_ID, contact: CONTACT_ID, stage: 'drafted' });
  contact = Contact.hydrate({
    _id: CONTACT_ID,
    user: USER_ID,
    fullName: 'Asha Rao',
    email: 'asha@example.com',
    company: 'Acme',
    status: 'active',
  });
  current = makeDraft();
  newest = { version: 1 };
  onList = [];

  jest.spyOn(User, 'findById').mockImplementation(() =>
    Object.assign(Promise.resolve(user), { select: async () => user })
  );
  jest.spyOn(Campaign, 'findOne').mockImplementation(async () => campaign);
  jest.spyOn(Outreach, 'findOne').mockImplementation(async () => outreach);
  jest.spyOn(Contact, 'findOne').mockImplementation(async () => contact);
  jest.spyOn(Suppression, 'find').mockImplementation(() => ({ select: async () => onList }));
  // A lookup by _id returns the draft; "newest version" lookups use the chain
  jest.spyOn(Draft, 'findOne').mockImplementation((query) =>
    query._id ? Promise.resolve(current) : { sort: () => ({ select: async () => newest }) }
  );
  jest.spyOn(Draft, 'create').mockImplementation(async (data) => {
    const doc = new Draft(data);
    await doc.validate(); // the real schema checks it
    return doc;
  });
  // Applies the update to a copy, but only when the status filter matches
  jest.spyOn(Draft, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    if (filter.status !== current.status) return null;
    const next = { ...current.toObject(), ...update.$set };
    if (update.$unset) delete next.approval;
    next.statusHistory = [...(next.statusHistory ?? []), update.$push.statusHistory];
    return Draft.hydrate(next);
  });
  jest.spyOn(Outreach, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

function call(method, url) {
  const token = jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 });
  return request(app)
    [method](url)
    .set('Cookie', `rf_session=${token}`)
    .set('X-ReachFlow-Client', 'test');
}

const edit = (body) => call('put', DRAFT_URL).send(body);
const setStatus = (body) => call('post', STATUS_URL).send(body);

describe('editing a draft', () => {
  it('needs a login', async () => {
    await request(app).put(DRAFT_URL).set('X-ReachFlow-Client', 'test').send({}).expect(401);
  });

  it('saves the user\u2019s wording as a NEW version and leaves the old one alone', async () => {
    const res = await edit({ subject: 'My own subject', body: `${BODY}\nP.S. Happy to share my resume.` }).expect(201);
    const draft = res.body.data.draft;

    expect(draft).toMatchObject({
      version: 2,
      source: 'user',
      basedOnVersion: 1,
      status: 'drafted',
      subject: 'My own subject',
      approval: null,
    });
    expect(draft.ai).toBeUndefined(); // the AI did not write this version
    expect(draft.history.map((entry) => entry.status)).toEqual(['drafted']);

    expect(Draft.create).toHaveBeenCalledTimes(1);
    expect(Draft.create.mock.calls[0][0]).toMatchObject({ user: USER_ID, outreach: outreach._id, version: 2 });
    // The old version's text was never touched
    expect(Draft.findOneAndUpdate).not.toHaveBeenCalled();
    expect(current.subject).toBe(SUBJECT);
    // A "drafted" person stays "drafted"
    expect(Outreach.updateOne).not.toHaveBeenCalled();
  });

  it('checks the new text again and saves the warnings', async () => {
    const res = await edit({ subject: 'Hello [Name]', body: `${BODY}\nSee https://made-up.example/me` }).expect(201);

    const warnings = res.body.data.draft.warnings.join(' ');
    expect(warnings).toContain('placeholder');
    expect(warnings).toContain('made-up.example');
  });

  it('cancels an approval: the new version is not approved and the stage goes back', async () => {
    outreach.stage = 'approved';
    current = makeDraft({ status: 'approved', approval: { hash: 'abc', approvedAt: new Date() } });

    const res = await edit({ subject: 'Changed subject', body: BODY }).expect(201);

    expect(res.body.data.draft.status).toBe('drafted');
    expect(res.body.data.draft.approval).toBeNull();
    expect(Outreach.updateOne).toHaveBeenCalledWith(
      { _id: outreach._id, user: USER_ID, stage: 'approved' },
      { $set: { stage: 'drafted' } }
    );
  });

  it('refuses when nothing changed', async () => {
    const res = await edit({ subject: SUBJECT, body: BODY }).expect(409);
    expect(res.body.message).toBe('Nothing was changed');
    expect(Draft.create).not.toHaveBeenCalled();
  });

  it('refuses to edit an older version, a paused campaign or a person past drafting', async () => {
    newest = { version: 2 };
    await edit({ subject: 'New', body: BODY }).expect(409);

    newest = { version: 1 };
    campaign.status = 'paused';
    await edit({ subject: 'New', body: BODY }).expect(409);

    campaign.status = 'active';
    outreach.stage = 'scheduled';
    await edit({ subject: 'New', body: BODY }).expect(409);

    expect(Draft.create).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown draft and 400 for bad input', async () => {
    current = null;
    await edit({ subject: 'New', body: BODY }).expect(404);
    await call('put', `${BASE}/not-an-id`).send({ subject: 'New', body: BODY }).expect(404);

    current = makeDraft();
    await edit({ subject: '', body: BODY }).expect(400);
    await edit({ subject: 'New' }).expect(400);
    // Fields the user must not choose are refused, not ignored
    await edit({ subject: 'New', body: BODY, status: 'approved' }).expect(400);
    await edit({ subject: 'New', body: BODY, user: '507f1f77bcf86cd799439012' }).expect(400);
  });

  it('asks the user to refresh when two edits happen at the same moment', async () => {
    Draft.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 }));
    await edit({ subject: 'New', body: BODY }).expect(409);
  });
});

describe('moving a draft through review', () => {
  it('drafted -> under-review, recorded in the history', async () => {
    const res = await setStatus({ status: 'under-review' }).expect(200);

    expect(res.body.data.draft.status).toBe('under-review');
    expect(res.body.data.draft.history.map((entry) => entry.status)).toEqual(['drafted', 'under-review']);
    expect(Draft.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: current._id, user: USER_ID, status: 'drafted' },
      expect.objectContaining({ $set: { status: 'under-review' } }),
      { new: true }
    );
    expect(Outreach.updateOne).not.toHaveBeenCalled();
  });

  it('cannot approve straight from drafted', async () => {
    const res = await setStatus({ status: 'approved' }).expect(409);
    expect(res.body.message).toContain('under review');
    expect(Draft.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('approves a clean draft: saves the fingerprint, moves the stage, hides the hash', async () => {
    current = makeDraft({ status: 'under-review' });

    const res = await setStatus({ status: 'approved' }).expect(200);
    const draft = res.body.data.draft;

    expect(draft.status).toBe('approved');
    expect(draft.approval).toMatchObject({ acknowledgedWarnings: false, current: true });
    expect(JSON.stringify(res.body)).not.toMatch(/[a-f0-9]{64}/); // the hash stays on the server

    const [filter, update] = Draft.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: current._id, user: USER_ID, status: 'under-review' });
    expect(update.$set.approval.hash).toBe(
      approvalHash({ email: 'asha@example.com', subject: SUBJECT, body: BODY, resumeId: RESUME_ID })
    );
    expect(Outreach.updateOne).toHaveBeenCalledWith(
      { _id: outreach._id, user: USER_ID, stage: 'drafted' },
      { $set: { stage: 'approved' } }
    );
  });

  it('needs the user to confirm warnings and unsupported claims', async () => {
    current = makeDraft({
      status: 'under-review',
      body: `${BODY}\nSee https://made-up.example/me`,
      ai: { model: 'm', factsUsed: [], missingInfo: [], unsupportedClaims: ['Says Acme loves interns'], warnings: [] },
    });

    const refused = await setStatus({ status: 'approved' }).expect(409);
    const listed = refused.body.errors.map((error) => error.message).join(' ');
    expect(listed).toContain('made-up.example');
    expect(listed).toContain('Says Acme loves interns');
    expect(Draft.findOneAndUpdate).not.toHaveBeenCalled();

    const accepted = await setStatus({ status: 'approved', acknowledgeWarnings: true }).expect(200);
    expect(accepted.body.data.draft.approval.acknowledgedWarnings).toBe(true);
  });

  it('never approves text that still has placeholders, even when confirmed', async () => {
    current = makeDraft({ status: 'under-review', subject: 'Hello [Name]' });

    const res = await setStatus({ status: 'approved', acknowledgeWarnings: true }).expect(409);
    expect(res.body.message).toContain('placeholder');
    expect(Draft.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('never approves for an archived contact or a Do Not Contact person', async () => {
    current = makeDraft({ status: 'under-review' });

    contact.status = 'archived';
    await setStatus({ status: 'approved' }).expect(409);

    contact.status = 'active';
    onList = [{ emailHash: hashEmail('asha@example.com') }];
    const res = await setStatus({ status: 'approved' }).expect(409);
    expect(res.body.message).toContain('Do Not Contact');

    expect(Draft.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('withdraws an approval: back to under-review, fingerprint removed, stage back', async () => {
    outreach.stage = 'approved';
    current = makeDraft({ status: 'approved', approval: { hash: 'abc', approvedAt: new Date() } });

    const res = await setStatus({ status: 'under-review' }).expect(200);

    expect(res.body.data.draft.status).toBe('under-review');
    expect(res.body.data.draft.approval).toBeNull();
    expect(Draft.findOneAndUpdate.mock.calls[0][1].$unset).toEqual({ approval: '' });
    expect(Outreach.updateOne).toHaveBeenCalledWith(
      { _id: outreach._id, user: USER_ID, stage: 'approved' },
      { $set: { stage: 'drafted' } }
    );
  });

  it('says so when the draft changed while the user was working', async () => {
    current = makeDraft({ status: 'under-review' });
    Draft.findOneAndUpdate.mockResolvedValue(null);

    const res = await setStatus({ status: 'approved' }).expect(409);
    expect(res.body.message).toContain('changed while');
    expect(Outreach.updateOne).not.toHaveBeenCalled();
  });

  it('refuses an older version, an unknown status and extra fields', async () => {
    newest = { version: 2 };
    await setStatus({ status: 'under-review' }).expect(409);

    newest = { version: 1 };
    for (const bad of [{ status: 'drafted' }, { status: 'sent' }, { status: 'scheduled' }, {}, { status: 'approved', acknowledgeWarnings: 'yes' }, { status: 'approved', approval: {} }]) {
      await setStatus(bad).expect(400);
    }
    expect(Draft.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('refuses a person who is not the user\u2019s', async () => {
    Outreach.findOne.mockResolvedValue(null);
    await setStatus({ status: 'under-review' }).expect(404);
  });
});

describe('the approval fingerprint', () => {
  const base = { email: 'asha@example.com', subject: 'S', body: 'B', resumeId: RESUME_ID };

  it('changes when the recipient, subject, text or resume changes', () => {
    const original = approvalHash(base);
    expect(approvalHash({ ...base })).toBe(original);
    expect(approvalHash({ ...base, email: 'other@example.com' })).not.toBe(original);
    expect(approvalHash({ ...base, subject: 'S2' })).not.toBe(original);
    expect(approvalHash({ ...base, body: 'B2' })).not.toBe(original);
    expect(approvalHash({ ...base, resumeId: null })).not.toBe(original);
    expect(approvalHash({ ...base, resumeId: '507f1f77bcf86cd799439098' })).not.toBe(original);
  });

  it('ignores upper case and spaces in the email address', () => {
    expect(approvalHash({ ...base, email: '  ASHA@Example.com ' })).toBe(approvalHash(base));
  });
});

describe('listing drafts with approvals', () => {
  const approved = (overrides = {}) =>
    makeDraft({
      status: 'approved',
      approval: {
        hash: approvalHash({ email: 'asha@example.com', subject: SUBJECT, body: BODY, resumeId: RESUME_ID }),
        approvedAt: new Date('2026-12-13T11:00:00Z'),
      },
      ...overrides,
    });

  const list = (drafts) => {
    jest.spyOn(Draft, 'find').mockImplementation(() => ({ sort: () => ({ limit: async () => drafts }) }));
    return call('get', BASE).expect(200);
  };

  it('marks the approval current while nothing changed, and never shows the hash', async () => {
    const res = await list([approved()]);

    expect(res.body.data.drafts[0].approval).toMatchObject({ current: true });
    expect(JSON.stringify(res.body)).not.toMatch(/[a-f0-9]{64}/);
  });

  it('marks the approval not current when the contact\u2019s email or the resume changed', async () => {
    contact.email = 'new-address@example.com';
    let res = await list([approved()]);
    expect(res.body.data.drafts[0].approval.current).toBe(false);

    contact.email = 'asha@example.com';
    campaign.resume = null;
    res = await list([approved()]);
    expect(res.body.data.drafts[0].approval.current).toBe(false);
  });

  it('never marks an older version current', async () => {
    const res = await list([makeDraft({ version: 2, status: 'drafted' }), approved({ version: 1 })]);

    expect(res.body.data.drafts[1].approval.current).toBe(false);
    expect(res.body.data.drafts[0].approval).toBeNull();
  });

  it('shows warnings kept inside "ai" on drafts from Step 21', async () => {
    const old = makeDraft({ warnings: undefined });
    old.ai.warnings = ['Old warning'];

    const res = await list([old]);
    expect(res.body.data.drafts[0].warnings).toEqual(['Old warning']);
  });
});