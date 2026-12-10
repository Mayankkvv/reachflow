import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import argon2 from 'argon2';
import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';

const password = 'correct horse battery staple';
let passwordHash;
let user;

beforeAll(async () => {
  passwordHash = await argon2.hash(password);
});

// The database calls are replaced, so no real database is touched
beforeEach(() => {
  user = {
    _id: { toString: () => 'abc123' },
    name: 'Test User',
    email: 'test@example.com',
    passwordHash,
    tokenVersion: 0,
  };
  jest.spyOn(User, 'findOne').mockImplementation(({ email }) => ({
    select: async () => (email === user.email ? user : null),
  }));
  jest.spyOn(User, 'findById').mockImplementation(async () => user);
  jest.spyOn(User, 'updateOne').mockImplementation(async () => {
    user.tokenVersion += 1;
  });
});

afterEach(() => jest.restoreAllMocks());

const post = (client, url) => client.post(url).set('X-ReachFlow-Client', 'test');

async function loggedInAgent() {
  const agent = request.agent(app); // an agent remembers cookies
  await post(agent, '/api/auth/login').send({ email: user.email, password }).expect(200);
  return agent;
}

describe('login sessions', () => {
  it('sets a protected cookie and keeps the token out of the body', async () => {
    const response = await post(request(app), '/api/auth/login').send({ email: user.email, password });

    expect(response.status).toBe(200);
    const cookie = response.headers['set-cookie'][0];
    expect(cookie).toMatch(/^rf_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(JSON.stringify(response.body)).not.toMatch(/token|passwordHash/i);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await post(request(app), '/api/auth/login').send({ email: user.email, password: 'nope' });
    const unknown = await post(request(app), '/api/auth/login').send({ email: 'no@example.com', password });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('protects /me', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Cookie', 'rf_session=fake').expect(401);

    const agent = await loggedInAgent();
    const response = await agent.get('/api/auth/me').expect(200);
    expect(response.body.data.user.email).toBe(user.email);
  });

  it('makes an old cookie useless after logout', async () => {
    const login = await post(request(app), '/api/auth/login').send({ email: user.email, password });
    const oldCookie = login.headers['set-cookie'][0].split(';')[0];

    await post(request(app), '/api/auth/logout').set('Cookie', oldCookie).expect(200);

    await request(app).get('/api/auth/me').set('Cookie', oldCookie).expect(401);
  });

  it('blocks state-changing requests without the client header', async () => {
    await request(app).post('/api/auth/login').send({ email: user.email, password }).expect(403);
  });

  it('blocks requests the browser marks as cross-site', async () => {
    await post(request(app), '/api/auth/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ email: user.email, password })
      .expect(403);
  });
});