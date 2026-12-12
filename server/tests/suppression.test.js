import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Contact } from '../src/models/Contact.js';
import { Outreach } from '../src/models/Outreach.js';
import { Suppression } from '../src/models/Suppression.js';
import { User } from '../src/models/User.js';
import { hashEmail } from '../src/services/suppression.service.js';

const USER_ID = '507f1f77bcf86cd799439011';
const CONTACT_ID = '507f1f77bcf86cd799439033';
const EMAIL = 'asha@example.com';
const HASH = hashEmail(EMAIL);

let onList; // rows the fake Do Not Contact list holds
let updateOne;
let deleteOne;

function makeContact(data = {}) {
  const contact = Contact.hydrate({
    _id: CONTACT_ID,
    user: USER_ID,
    fullName: 'Asha Rao',
    email: EMAIL,
    ...data,
  });
  jest.spyOn(contact, 'save').mockImplementation(async () => contact);
  return contact;
}

beforeEach(() => {
  const user = User.hydrate({ _id: USER_ID, name: 'Test', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockResolvedValue(user);

  onList = [];
  jest.spyOn(Suppression, 'find').mockImplementation(() => ({ select: async () => onList }));
  updateOne = jest.spyOn(Suppression, 'updateOne').mockResolvedValue({});
  deleteOne = jest.spyOn(Suppression, 'deleteOne').mockResolvedValue({ deletedCount: 1 });
});

afterEach(() => jest.restoreAllMocks());

function call(method, url) {
  const token = jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 });
  return request(app)
    [method](url)
    .set('Cookie', `rf_session=${token}`)
    .set('X-ReachFlow-Client', 'test');
}

describe('email fingerprint', () => {
  it('is stable, ignores case and spaces, and hides the address', () => {
    expect(hashEmail('  Asha@Example.com ')).toBe(HASH);
    expect(HASH).toMatch(/^[0-9a-f]{64}$/);
    expect(HASH).not.toContain('asha');
    expect(hashEmail('other@example.com')).not.toBe(HASH);
  });
});

describe('Do Not Contact', () => {
  it('needs a login', async () => {
    // The client header is sent, so the login check is what answers
    const anonymous = (method, url) =>
      request(app)[method](url).set('X-ReachFlow-Client', 'test');

    await anonymous('post', `/api/contacts/${CONTACT_ID}/do-not-contact`).expect(401);
    await anonymous('delete', '/api/suppressions').expect(401);
  });

  it('marks a contact, storing only the fingerprint', async () => {
    jest.spyOn(Contact, 'findOne').mockResolvedValue(makeContact());

    const response = await call('post', `/api/contacts/${CONTACT_ID}/do-not-contact`)
      .send({ reason: 'opted-out' })
      .expect(200);

    expect(response.body.data.contact.doNotContact).toBe(true);
    expect(updateOne).toHaveBeenCalledWith(
      { user: USER_ID, emailHash: HASH },
      { $setOnInsert: { reason: 'opted-out' } },
      { upsert: true }
    );
    expect(JSON.stringify(updateOne.mock.calls)).not.toContain(EMAIL);
  });

  it('uses "manual" when no reason is sent, and rejects an invalid one', async () => {
    jest.spyOn(Contact, 'findOne').mockResolvedValue(makeContact());

    await call('post', `/api/contacts/${CONTACT_ID}/do-not-contact`).expect(200);
    expect(updateOne.mock.calls[0][1]).toEqual({ $setOnInsert: { reason: 'manual' } });

    await call('post', `/api/contacts/${CONTACT_ID}/do-not-contact`)
      .send({ reason: 'because' })
      .expect(400);
  });

  it('allows a contact again', async () => {
    jest.spyOn(Contact, 'findOne').mockResolvedValue(makeContact());

    const response = await call('delete', `/api/contacts/${CONTACT_ID}/do-not-contact`).expect(200);

    expect(response.body.data.contact.doNotContact).toBe(false);
    expect(deleteOne).toHaveBeenCalledWith({ user: USER_ID, emailHash: HASH });
  });

  it('cannot touch another user’s contact', async () => {
    jest.spyOn(Contact, 'findOne').mockResolvedValue(null);

    await call('post', `/api/contacts/${CONTACT_ID}/do-not-contact`).expect(404);
    await call('delete', `/api/contacts/${CONTACT_ID}/do-not-contact`).expect(404);
    expect(updateOne).not.toHaveBeenCalled();
    expect(deleteOne).not.toHaveBeenCalled();
  });

  it('shows the flag on the list', async () => {
    onList = [{ emailHash: HASH }];
    const other = makeContact({ _id: '507f1f77bcf86cd799439044', email: 'other@example.com' });
    const query = { sort: () => query, skip: () => query, limit: async () => [makeContact(), other] };
    jest.spyOn(Contact, 'find').mockReturnValue(query);
    jest.spyOn(Contact, 'countDocuments').mockResolvedValue(2);

    const { body } = await call('get', '/api/contacts').expect(200);

    expect(body.data.contacts.map((contact) => contact.doNotContact)).toEqual([true, false]);
  });

  it('refuses to add a blocked person', async () => {
    onList = [{ emailHash: HASH }];
    const create = jest.spyOn(Contact, 'create');

    const response = await call('post', '/api/contacts')
      .send({ fullName: 'Asha Rao', email: 'ASHA@example.com' })
      .expect(409);

    expect(response.body.errors[0]).toMatchObject({ field: 'email' });
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses to change a contact to a blocked email, but allows other edits', async () => {
    const contact = makeContact({ email: 'new@example.com' });
    jest.spyOn(Contact, 'findOne').mockResolvedValue(contact);
    onList = [{ emailHash: HASH }];

    await call('put', `/api/contacts/${CONTACT_ID}`)
      .send({ fullName: 'Asha Rao', email: EMAIL })
      .expect(409);
    expect(contact.save).not.toHaveBeenCalled();

    // The same email as before is not checked again
    const blockedContact = makeContact();
    Contact.findOne.mockResolvedValue(blockedContact);
    const response = await call('put', `/api/contacts/${CONTACT_ID}`)
      .send({ fullName: 'Asha R', email: EMAIL })
      .expect(200);
    expect(response.body.data.contact.doNotContact).toBe(true);
  });

  it('keeps the block when the contact is deleted', async () => {
    jest.spyOn(Contact, 'findOneAndDelete').mockResolvedValue(makeContact());
    jest.spyOn(Outreach, 'deleteMany').mockResolvedValue({ deletedCount: 0 });

    await call('delete', `/api/contacts/${CONTACT_ID}`).expect(200);

    expect(deleteOne).not.toHaveBeenCalled();
  });

  it('removes a person by email, for deleted contacts', async () => {
    await call('delete', '/api/suppressions').send({ email: ' ASHA@example.com ' }).expect(200);
    expect(deleteOne).toHaveBeenCalledWith({ user: USER_ID, emailHash: HASH });

    deleteOne.mockResolvedValue({ deletedCount: 0 });
    await call('delete', '/api/suppressions').send({ email: EMAIL }).expect(404);
    await call('delete', '/api/suppressions').send({ email: 'nope' }).expect(400);
  });
});