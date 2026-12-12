import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { Contact } from '../src/models/Contact.js';
import { Outreach } from '../src/models/Outreach.js';
import { Suppression } from '../src/models/Suppression.js';
import { User } from '../src/models/User.js';
import { hashEmail } from '../src/services/suppression.service.js';

const USER_ID = '507f1f77bcf86cd799439011';
const CAMPAIGN_ID = '507f1f77bcf86cd799439044';
const OUTREACH_ID = '507f1f77bcf86cd799439055';
const ids = {
  ok: '507f1f77bcf86cd799439031',
  ok2: '507f1f77bcf86cd799439032',
  archived: '507f1f77bcf86cd799439033',
  blocked: '507f1f77bcf86cd799439034',
  missing: '507f1f77bcf86cd799439035',
};

const makeCampaign = (status = 'active') =>
  Campaign.hydrate({
    _id: CAMPAIGN_ID,
    user: USER_ID,
    name: 'Backend intern',
    company: 'Acme',
    roleTitle: 'Intern',
    status,
  });

const makeContact = (id, email, status = 'active') =>
  Contact.hydrate({ _id: id, user: USER_ID, fullName: 'Person', email, status });

let onList; // rows the fake Do Not Contact list holds

beforeEach(() => {
  const user = User.hydrate({ _id: USER_ID, name: 'Test', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockResolvedValue(user);
  jest.spyOn(Campaign, 'findOne').mockResolvedValue(makeCampaign());
  onList = [];
  jest.spyOn(Suppression, 'find').mockImplementation(() => ({ select: async () => onList }));
});

afterEach(() => jest.restoreAllMocks());

// Starts a request as the logged-in user
function call(method, url) {
  const token = jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 });
  return request(app)
    [method](url)
    .set('Cookie', `rf_session=${token}`)
    .set('X-ReachFlow-Client', 'test');
}

const link = (contactIds) => call('post', `/api/campaigns/${CAMPAIGN_ID}/outreach`).send({ contactIds });

// Fakes Contact.find(...).select(...)
const mockContacts = (contacts) =>
  jest.spyOn(Contact, 'find').mockReturnValue({ select: async () => contacts });

describe('linking contacts to a campaign', () => {
  it('needs a login', async () => {
    await request(app).get(`/api/campaigns/${CAMPAIGN_ID}/outreach`).expect(401);
  });

  it('links eligible contacts and reports every one it skips', async () => {
    const contacts = [
      makeContact(ids.ok, 'ok@example.com'),
      makeContact(ids.ok2, 'ok2@example.com'),
      makeContact(ids.archived, 'archived@example.com', 'archived'),
      makeContact(ids.blocked, 'blocked@example.com'),
    ];
    const find = mockContacts(contacts);
    onList = [{ emailHash: hashEmail('blocked@example.com') }];
    // Two are new, none existed before
    const bulkWrite = jest.spyOn(Outreach, 'bulkWrite').mockResolvedValue({ upsertedCount: 2 });

    const response = await link([ids.ok, ids.ok2, ids.archived, ids.blocked, ids.missing]).expect(200);

    expect(response.body.data).toEqual({
      added: 2,
      alreadyLinked: 0,
      skipped: [
        { contactId: ids.archived, reason: 'archived' },
        { contactId: ids.blocked, reason: 'do-not-contact' },
        { contactId: ids.missing, reason: 'not-found' },
      ],
    });
    // Only my own contacts are looked up
    expect(find.mock.calls[0][0].user).toBe(USER_ID);
    // One record per eligible contact, never one for a skipped contact
    const [operations, options] = bulkWrite.mock.calls[0];
    expect(operations.map((op) => op.updateOne.filter.contact)).toEqual([ids.ok, ids.ok2]);
    expect(operations[0].updateOne.filter).toMatchObject({ user: USER_ID });
    expect(operations[0].updateOne.update.$setOnInsert.stage).toBe('new');
    expect(operations[0].updateOne.upsert).toBe(true);
    expect(options).toEqual({ timestamps: false, ordered: false });
  });

  it('counts contacts that were already linked', async () => {
    mockContacts([makeContact(ids.ok, 'ok@example.com')]);
    jest.spyOn(Outreach, 'bulkWrite').mockResolvedValue({ upsertedCount: 0 });

    const response = await link([ids.ok]).expect(200);

    expect(response.body.data).toEqual({ added: 0, alreadyLinked: 1, skipped: [] });
  });

  it('counts a repeated ID once and writes nothing when nobody is eligible', async () => {
    mockContacts([makeContact(ids.archived, 'archived@example.com', 'archived')]);
    const bulkWrite = jest.spyOn(Outreach, 'bulkWrite');

    const response = await link([ids.archived, ids.archived.toUpperCase()]).expect(200);

    expect(response.body.data.skipped).toHaveLength(1);
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it('refuses a completed campaign', async () => {
    Campaign.findOne.mockResolvedValue(makeCampaign('completed'));
    const find = jest.spyOn(Contact, 'find');

    await link([ids.ok]).expect(409);
    expect(find).not.toHaveBeenCalled();
  });

  it('rejects bad input', async () => {
    const bad = [
      {},
      { contactIds: [] },
      { contactIds: 'abc' },
      { contactIds: ['not-an-id'] },
      { contactIds: [ids.ok, 7] },
      { contactIds: Array.from({ length: 101 }, () => ids.ok) },
      { contactIds: [ids.ok], user: '507f1f77bcf86cd799439099' },
    ];
    const bulkWrite = jest.spyOn(Outreach, 'bulkWrite');

    for (const body of bad) {
      await call('post', `/api/campaigns/${CAMPAIGN_ID}/outreach`).send(body).expect(400);
    }
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it('answers 404 for another user’s campaign or a bad ID', async () => {
    Campaign.findOne.mockResolvedValue(null);
    const bulkWrite = jest.spyOn(Outreach, 'bulkWrite');

    await link([ids.ok]).expect(404);
    await call('get', `/api/campaigns/${CAMPAIGN_ID}/outreach`).expect(404);
    await call('delete', `/api/campaigns/${CAMPAIGN_ID}/outreach/${OUTREACH_ID}`).expect(404);
    await call('post', '/api/campaigns/not-an-id/outreach').send({ contactIds: [ids.ok] }).expect(404);
    expect(bulkWrite).not.toHaveBeenCalled();
  });
});

describe('the contacts of a campaign', () => {
  it('lists them with the Do Not Contact flag, using two queries for the page', async () => {
    const records = [
      Outreach.hydrate({ _id: OUTREACH_ID, user: USER_ID, campaign: CAMPAIGN_ID, contact: ids.ok, stage: 'new' }),
      Outreach.hydrate({ _id: '507f1f77bcf86cd799439056', user: USER_ID, campaign: CAMPAIGN_ID, contact: ids.blocked, stage: 'new' }),
    ];
    const query = {
      sort: jest.fn(() => query),
      skip: jest.fn(() => query),
      limit: jest.fn(async () => records),
    };
    const find = jest.spyOn(Outreach, 'find').mockReturnValue(query);
    jest.spyOn(Outreach, 'countDocuments').mockResolvedValue(7);
    const contactFind = jest
      .spyOn(Contact, 'find')
      .mockResolvedValue([
        makeContact(ids.ok, 'ok@example.com'),
        makeContact(ids.blocked, 'blocked@example.com'),
      ]);
    onList = [{ emailHash: hashEmail('blocked@example.com') }];

    const response = await call('get', `/api/campaigns/${CAMPAIGN_ID}/outreach?page=2&limit=5`).expect(200);

    expect(find.mock.calls[0][0].user).toBe(USER_ID);
    expect(String(find.mock.calls[0][0].campaign)).toBe(CAMPAIGN_ID);
    expect(query.skip).toHaveBeenCalledWith(5);
    expect(contactFind).toHaveBeenCalledTimes(1);
    expect(response.body.data.outreach.map((item) => item.contact.doNotContact)).toEqual([false, true]);
    expect(response.body.data.outreach[0]).toMatchObject({ id: OUTREACH_ID, stage: 'new' });
    expect(response.body.data.pagination).toEqual({ page: 2, limit: 5, total: 7, totalPages: 2 });
  });

  it('rejects a bad query string', async () => {
    await call('get', `/api/campaigns/${CAMPAIGN_ID}/outreach?limit=1000`).expect(400);
    await call('get', `/api/campaigns/${CAMPAIGN_ID}/outreach?stage=sent`).expect(400);
  });
});

describe('removing a contact from a campaign', () => {
  const url = `/api/campaigns/${CAMPAIGN_ID}/outreach/${OUTREACH_ID}`;

  it('removes a record where nothing has happened yet', async () => {
    const remove = jest
      .spyOn(Outreach, 'findOneAndDelete')
      .mockResolvedValue(Outreach.hydrate({ _id: OUTREACH_ID, user: USER_ID, campaign: CAMPAIGN_ID, contact: ids.ok }));

    await call('delete', url).expect(200);

    const filter = remove.mock.calls[0][0];
    expect(filter).toMatchObject({ _id: OUTREACH_ID, user: USER_ID, stage: 'new' });
    expect(String(filter.campaign)).toBe(CAMPAIGN_ID);
  });

  it('refuses a record that already has activity', async () => {
    jest.spyOn(Outreach, 'findOneAndDelete').mockResolvedValue(null);
    jest.spyOn(Outreach, 'exists').mockResolvedValue({ _id: OUTREACH_ID });

    await call('delete', url).expect(409);
  });

  it('answers 404 for a missing record or a bad ID', async () => {
    jest.spyOn(Outreach, 'findOneAndDelete').mockResolvedValue(null);
    jest.spyOn(Outreach, 'exists').mockResolvedValue(null);

    await call('delete', url).expect(404);
    await call('delete', `/api/campaigns/${CAMPAIGN_ID}/outreach/not-an-id`).expect(404);
  });
});

describe('deleting a contact', () => {
  it('also deletes its outreach records', async () => {
    jest.spyOn(Contact, 'findOneAndDelete').mockResolvedValue(makeContact(ids.ok, 'ok@example.com'));
    const removeOutreach = jest.spyOn(Outreach, 'deleteMany').mockResolvedValue({ deletedCount: 2 });

    await call('delete', `/api/contacts/${ids.ok}`).expect(200);

    const filter = removeOutreach.mock.calls[0][0];
    expect(filter.user).toBe(USER_ID);
    expect(String(filter.contact)).toBe(ids.ok);
  });
});