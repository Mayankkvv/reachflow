import { afterEach, describe, expect, it, jest } from '@jest/globals';
import argon2 from 'argon2';
import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';

// These tests replace User.create, so no real database is touched
const validBody = {
  name: 'Test User',
  email: '  Test.User@Example.com ',
  password: 'correct horse battery staple',
};

const send = (body) =>
  request(app).post('/api/auth/register').set('X-ReachFlow-Client', 'test').send(body);

afterEach(() => jest.restoreAllMocks());

describe('POST /api/auth/register', () => {
  it('creates a user and never stores or returns the plain password', async () => {
    const create = jest.spyOn(User, 'create').mockImplementation(async (data) => ({
      ...data,
      _id: { toString: () => 'abc123' },
      createdAt: new Date(),
    }));

    const response = await send(validBody);

    expect(response.status).toBe(201);
    expect(response.body.data.user.email).toBe('test.user@example.com');
    expect(response.body.data.user).not.toHaveProperty('passwordHash');

    const saved = create.mock.calls[0][0];
    expect(saved).not.toHaveProperty('password');
    expect(saved.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(argon2.verify(saved.passwordHash, validBody.password)).resolves.toBe(true);
  });

  it('rejects missing fields', async () => {
    const response = await send({});

    expect(response.status).toBe(400);
    expect(response.body.errors.map((e) => e.field)).toEqual(['name', 'email', 'password']);
  });

  it('rejects a short password and a bad email', async () => {
    const response = await send({ name: 'Test', email: 'nope', password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveLength(2);
  });

  it('rejects unknown fields', async () => {
    const create = jest.spyOn(User, 'create');
    const response = await send({ ...validBody, role: 'admin' });

    expect(response.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('returns 409 for a duplicate email', async () => {
    jest.spyOn(User, 'create').mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 }));

    const response = await send(validBody);

    expect(response.status).toBe(409);
  });

  it('rejects malformed JSON', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{bad');

    expect(response.status).toBe(400);
  });

  // Keep this last: it uses up the limit
  it('blocks too many attempts', async () => {
    let response;
    for (let i = 0; i < 11; i += 1) response = await send({});

    expect(response.status).toBe(429);
  });
});