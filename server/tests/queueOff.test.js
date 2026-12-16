import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';

// No REDIS_URL: the app must run, and the queue must say plainly that it is not set up
delete process.env.REDIS_URL;

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { getOutreachQueue } = await import('../src/queues/outreachQueue.js');

const USER_ID = '507f1f77bcf86cd799439011';
const H = { 'X-ReachFlow-Client': 'web' };
const session = () => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 })}`;

beforeEach(() => {
  jest.spyOn(User, 'findById').mockImplementation((id) => {
    const user = User.hydrate({ _id: id, name: 'Test', email: 't@example.com', tokenVersion: 0 });
    return Object.assign(Promise.resolve(user), { select: async () => user });
  });
});
afterEach(() => jest.restoreAllMocks());

describe('queue without Redis', () => {
  it('creates no queue', () => {
    expect(getOutreachQueue()).toBeNull();
  });

  it('reports that the queue is not set up', async () => {
    const res = await request(app).get('/api/queue').set('Cookie', [session()]).set(H);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ configured: false, connected: false });
  });

  it('refuses to ping and says how to fix it', async () => {
    const res = await request(app).post('/api/queue/ping').set('Cookie', [session()]).set(H);
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/REDIS_URL/);
  });

  it('does not find any ping', async () => {
    const res = await request(app)
      .get('/api/queue/ping/ping_083b9825-f937-4461-8d81-1552ccb880ee')
      .set('Cookie', [session()])
      .set(H);
    expect(res.status).toBe(503);
  });
});
