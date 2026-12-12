import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Contact } from '../src/models/Contact.js';
import { Suppression } from '../src/models/Suppression.js';
import { User } from '../src/models/User.js';

const USER_ID = '507f1f77bcf86cd799439011';
const CONTACT_ID = '507f1f77bcf86cd799439033';
const VALID = { fullName: 'Asha Rao', email: '  Asha@Example.com ' };

// A real Mongoose document that never touches a database
function makeContact(data) {
  const contact = Contact.hydrate({ _id: CONTACT_ID, user: USER_ID, ...data });
  jest.spyOn(contact, 'save').mockImplementation(async () => {
    await contact.validate();
    return contact;
  });
  return contact;
}

let create;

beforeEach(() => {
  const user = User.hydrate({ _id: USER_ID, name: 'Test', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockResolvedValue(user);
  // Nobody is on the Do Not Contact list in these tests
  jest.spyOn(Suppression, 'find').mockImplementation(() => ({ select: async () => [] }));
  create = jest.spyOn(Contact, 'create').mockImplementation(async (data) => makeContact(data));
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

// Fakes Contact.find(...).sort().skip().limit()
function mockList(contacts, total) {
  const query = {
    sort: jest.fn(() => query),
    skip: jest.fn(() => query),
    limit: jest.fn(async () => contacts),
  };
  const find = jest.spyOn(Contact, 'find').mockReturnValue(query);
  jest.spyOn(Contact, 'countDocuments').mockResolvedValue(total);
  return { find, query };
}

describe('contacts', () => {
  it('needs a login', async () => {
    await request(app).get('/api/contacts').expect(401);
  });

  it('creates a contact with a cleaned email and defaults', async () => {
    const response = await call('post', '/api/contacts').send(VALID).expect(201);

    expect(response.body.data.contact).toMatchObject({
      email: 'asha@example.com',
      relationshipType: 'other',
      status: 'active',
    });
    expect(create.mock.calls[0][0].user).toBe(USER_ID);
  });

  it('rejects bad input, including an attempt to choose the owner', async () => {
    const bad = [
      { fullName: 'A', email: 'not-an-email' },
      { ...VALID, relationshipType: 'friend' },
      { ...VALID, linkedinUrl: 'javascript:alert(1)' },
      { ...VALID, user: '507f1f77bcf86cd799439099' },
    ];

    for (const body of bad) await call('post', '/api/contacts').send(body).expect(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('reports a duplicate email on the email field', async () => {
    create.mockRejectedValue(Object.assign(new Error('duplicate'), { code: 11000 }));

    const response = await call('post', '/api/contacts').send(VALID).expect(409);
    expect(response.body.errors[0].field).toBe('email');
  });

  it('lists only my contacts, with filters, safe search and pages', async () => {
    const { find, query } = mockList([makeContact({ fullName: 'Asha', email: 'asha@example.com' })], 11);

    const response = await call(
      'get',
      '/api/contacts?search=a.c&relationshipType=hr&page=2&limit=5'
    ).expect(200);

    const filter = find.mock.calls[0][0];
    expect(filter.user).toBe(USER_ID);
    expect(filter.relationshipType).toBe('hr');
    expect(filter.$or[0].fullName.source).toBe('a\\.c');
    expect(query.skip).toHaveBeenCalledWith(5);
    expect(response.body.data.pagination).toEqual({ page: 2, limit: 5, total: 11, totalPages: 3 });
  });

  it('rejects a bad query string', async () => {
    await call('get', '/api/contacts?limit=1000').expect(400);
    await call('get', '/api/contacts?status=deleted').expect(400);
    await call('get', '/api/contacts?search=a&search=b').expect(400);
  });

  it('updates my contact', async () => {
    const contact = makeContact({ fullName: 'Old', email: 'old@example.com' });
    const findOne = jest.spyOn(Contact, 'findOne').mockResolvedValue(contact);

    const response = await call('put', `/api/contacts/${CONTACT_ID}`)
      .send({ ...VALID, status: 'archived' })
      .expect(200);

    expect(findOne).toHaveBeenCalledWith({ _id: CONTACT_ID, user: USER_ID });
    expect(contact.save).toHaveBeenCalled();
    expect(response.body.data.contact.status).toBe('archived');
  });

  it('answers 404 for another user’s contact or a bad ID', async () => {
    jest.spyOn(Contact, 'findOne').mockResolvedValue(null);
    jest.spyOn(Contact, 'findOneAndDelete').mockResolvedValue(null);

    await call('get', `/api/contacts/${CONTACT_ID}`).expect(404);
    await call('put', `/api/contacts/${CONTACT_ID}`).send(VALID).expect(404);
    await call('delete', `/api/contacts/${CONTACT_ID}`).expect(404);
    await call('delete', '/api/contacts/not-an-id').expect(404);
  });
});