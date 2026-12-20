import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';

// The queue is switched on for this file only, and BullMQ and ioredis are replaced by
// fakes: these tests never need a real Redis. (Settings are read when the app loads,
// so everything below is imported after they are set)
process.env.REDIS_URL = 'redis://:not-a-real-password@127.0.0.1:6390';

const USER_ID = '507f1f77bcf86cd799439011';
const OTHER_ID = '507f1f77bcf86cd799439022';
const H = { 'X-ReachFlow-Client': 'web' };

const fake = { queue: null, instances: [], infoText: '' };

class FakeQueue {
  constructor(name, options) {
    this.name = name;
    this.options = options;
    this.listeners = {};
    fake.instances.push(this);
    fake.queue = this;
    this.waitUntilReady = jest.fn(async () => {});
    this.add = jest.fn(async (name, data, opts) => ({ id: opts.jobId, name, data }));
    this.getJobCounts = jest.fn(async () => ({ waiting: 2, active: 1, delayed: 0, completed: 5, failed: 1 }));
    this.getJob = jest.fn(async () => null);
    this.close = jest.fn(async () => {});
  }
  on(event, handler) {
    this.listeners[event] = handler;
    return this;
  }
}

class FakeRedis {
  constructor() {
    this.info = jest.fn(async () => fake.infoText);
    this.disconnect = jest.fn();
  }
  on() {}
}

jest.unstable_mockModule('bullmq', () => ({ Queue: FakeQueue, Worker: class {} }));
jest.unstable_mockModule('ioredis', () => ({ Redis: FakeRedis }));

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { closeOutreachQueue } = await import('../src/queues/outreachQueue.js');
const { resetRedisErrorLog } = await import('../src/config/redis.js');

const session = (id = USER_ID) => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: id, expiresIn: 60 })}`;
const as = (req, id) => req.set('Cookie', [session(id)]).set(H);

const INFO = 'redis_version:7.2.6\r\n# Memory\r\nmaxmemory_policy:noeviction\r\n# Persistence\r\naof_enabled:1\r\n';

// A job as BullMQ would return it
const job = ({ name = 'ping', userId = USER_ID, state = 'waiting', returnvalue = null } = {}) => ({
  name,
  data: { userId },
  returnvalue,
  getState: async () => state,
});

beforeEach(() => {
  fake.infoText = INFO;
  resetRedisErrorLog(); // errors are only printed once in a while; start fresh
  jest.spyOn(User, 'findById').mockImplementation((id) => {
    const user = User.hydrate({ _id: id, name: 'Test', email: 't@example.com', tokenVersion: 0 });
    return Object.assign(Promise.resolve(user), { select: async () => user });
  });
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  jest.restoreAllMocks();
  await closeOutreachQueue(); // the next test gets a fresh fake queue
  fake.instances = [];
  fake.queue = null;
});

describe('queue login and limits', () => {
  it('needs a login for every queue route', async () => {
    expect((await request(app).get('/api/queue').set(H)).status).toBe(401);
    expect((await request(app).post('/api/queue/ping').set(H)).status).toBe(401);
    expect((await request(app).get('/api/queue/ping/ping_00000000-0000-0000-0000-000000000000').set(H)).status).toBe(401);
    expect(fake.instances).toHaveLength(0); // not even created
  });

  it('refuses a ping without the CSRF header', async () => {
    const res = await request(app).post('/api/queue/ping').set('Cookie', [session()]);
    expect(res.status).toBe(403);
    expect(fake.queue).toBeNull(); // refused before the queue was even created
  });
});

describe('queue setup', () => {
  it('never retries a failed job by itself (no duplicate emails)', async () => {
    await as(request(app).get('/api/queue'));
    const { defaultJobOptions, prefix } = fake.queue.options;
    expect(defaultJobOptions.attempts).toBe(1);
    expect(defaultJobOptions.removeOnComplete).toBeDefined();
    expect(defaultJobOptions.removeOnFail).toBeDefined();
    expect(prefix).toBe('reachflow');
  });

  it('makes the API fail at once when Redis is down (no waiting in memory)', async () => {
    await as(request(app).get('/api/queue'));
    const { connection } = fake.queue.options;
    expect(connection.enableOfflineQueue).toBe(false);
    expect(connection.host).toBe('127.0.0.1');
    expect(connection.port).toBe(6390);
    expect(connection.password).toBe('not-a-real-password');
  });

  it('handles queue errors instead of crashing', async () => {
    await as(request(app).get('/api/queue'));
    expect(typeof fake.queue.listeners.error).toBe('function');
    expect(() => fake.queue.listeners.error(new Error('connect ECONNREFUSED'))).not.toThrow();
  });
});

describe('GET /api/queue', () => {
  it('reports job counts and Redis safety settings', async () => {
    const res = await as(request(app).get('/api/queue'));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      configured: true,
      connected: true,
      counts: { waiting: 2, active: 1, delayed: 0, completed: 5, failed: 1 },
      redis: { version: '7.2.6', evictionPolicy: 'noeviction', evictionOk: true, persistenceOn: true },
    });
  });

  it('flags a Redis that may delete jobs', async () => {
    fake.infoText = 'redis_version:7.0.0\r\nmaxmemory_policy:allkeys-lru\r\naof_enabled:0\r\n';
    const res = await as(request(app).get('/api/queue'));
    expect(res.body.data.redis).toMatchObject({ evictionPolicy: 'allkeys-lru', evictionOk: false, persistenceOn: false });
  });

  it('still answers when the host blocks INFO', async () => {
    fake.infoText = ''; // nothing readable
    const res = await as(request(app).get('/api/queue'));
    expect(res.body.data.connected).toBe(true);
    expect(res.body.data.redis).toEqual({ version: null, evictionPolicy: null, evictionOk: null, persistenceOn: null });
  });

  it('says "not connected" without leaking details when Redis fails', async () => {
    await as(request(app).get('/api/queue')); // creates the queue
    fake.queue.getJobCounts.mockRejectedValue(new Error('connect ECONNREFUSED redis://:secret@10.0.0.1:6379'));
    const res = await as(request(app).get('/api/queue'));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ configured: true, connected: false });
    expect(JSON.stringify(res.body)).not.toMatch(/secret|ECONNREFUSED/);
  });

  it('never prints a Redis address or password in the logs', async () => {
    await as(request(app).get('/api/queue'));
    fake.queue.listeners.error(new Error('failed redis://:not-a-real-password@127.0.0.1:6390'));
    const printed = console.error.mock.calls.flat().join(' ');
    expect(printed).toContain('Redis problem'); // it did print something...
    expect(printed).not.toContain('not-a-real-password'); // ...but not the password
  });
});

describe('POST /api/queue/ping', () => {
  it('adds a ping job for the logged-in user and sends nothing else', async () => {
    const res = await as(request(app).post('/api/queue/ping'));
    expect(res.status).toBe(202);
    expect(res.body.data.jobId).toMatch(/^ping_[0-9a-f-]{36}$/);

    expect(fake.queue.add).toHaveBeenCalledTimes(1);
    const [name, data, opts] = fake.queue.add.mock.calls[0];
    expect(name).toBe('ping');
    expect(data).toEqual({ userId: USER_ID });
    expect(opts.jobId).toBe(res.body.data.jobId);
  });

  it('does not add the job at all when Redis is not ready (no late surprise jobs)', async () => {
    await as(request(app).get('/api/queue'));
    fake.queue.waitUntilReady.mockRejectedValue(new Error('Connection is closed.'));
    const res = await as(request(app).post('/api/queue/ping'));
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/not available/);
    expect(fake.queue.add).not.toHaveBeenCalled();
  });

  it('answers 503 when adding fails', async () => {
    await as(request(app).get('/api/queue'));
    fake.queue.add.mockRejectedValue(new Error('Stream is not writeable'));
    const res = await as(request(app).post('/api/queue/ping'));
    expect(res.status).toBe(503);
  });
});

describe('GET /api/queue/ping/:jobId', () => {
  const ID = 'ping_083b9825-f937-4461-8d81-1552ccb880ee';

  async function lookup(found, id = ID, userId = USER_ID) {
    await as(request(app).get('/api/queue')); // creates the queue
    fake.queue.getJob.mockResolvedValue(found);
    return as(request(app).get(`/api/queue/ping/${id}`), userId);
  }

  it('shows a ping that is still waiting for the worker', async () => {
    const res = await lookup(job({ state: 'waiting' }));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ jobId: ID, state: 'waiting', result: null, failed: false });
  });

  it('shows the answer of a finished ping', async () => {
    const result = { pong: true, handledAt: '2026-12-16T05:00:00.000Z' };
    const res = await lookup(job({ state: 'completed', returnvalue: result }));
    expect(res.body.data).toEqual({ jobId: ID, state: 'completed', result, failed: false });
  });

  it('shows a failed ping without the error text', async () => {
    const res = await lookup({ ...job({ state: 'failed' }), failedReason: 'secret detail' });
    expect(res.body.data).toEqual({ jobId: ID, state: 'failed', result: null, failed: true });
  });

  it('says "not found" for a missing job', async () => {
    expect((await lookup(undefined)).status).toBe(404);
  });

  it("hides another user's job", async () => {
    const res = await lookup(job({ userId: OTHER_ID }));
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Job not found');
  });

  it('only shows jobs of type ping', async () => {
    expect((await lookup(job({ name: 'mystery' }))).status).toBe(404);
  });

  it('does not even ask Redis for ids of the wrong shape', async () => {
    const res = await lookup(job(), '12');
    expect(res.status).toBe(404);
    expect(fake.queue.getJob).not.toHaveBeenCalled();
  });
});
