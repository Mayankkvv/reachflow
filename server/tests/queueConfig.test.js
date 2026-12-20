import { spawnSync } from 'node:child_process';
import { describe, expect, it } from '@jest/globals';
import { parseRedisUrl } from '../src/config/redis.js';
import { defaultJobOptions } from '../src/queues/outreachQueue.js';
import { JOB_PING, processOutreachJob } from '../src/queues/processors.js';
import { readInfo } from '../src/services/queue.service.js';

describe('parseRedisUrl', () => {
  it('reads a plain local address', () => {
    expect(parseRedisUrl('redis://127.0.0.1:6379')).toEqual({ host: '127.0.0.1', port: 6379, db: 0 });
  });

  it('uses the default port and database', () => {
    expect(parseRedisUrl('redis://localhost')).toEqual({ host: 'localhost', port: 6379, db: 0 });
  });

  it('reads user, password and database, and decodes special characters', () => {
    expect(parseRedisUrl('redis://me:p%40ss%2Fword@cache.example.com:6380/2')).toEqual({
      host: 'cache.example.com',
      port: 6380,
      db: 2,
      username: 'me',
      password: 'p@ss/word',
    });
  });

  it('turns on TLS for rediss://', () => {
    expect(parseRedisUrl('rediss://default:abc@x.upstash.io:6379').tls).toEqual({});
    expect(parseRedisUrl('redis://127.0.0.1:6379').tls).toBeUndefined();
  });

  it('handles an IPv6 address', () => {
    expect(parseRedisUrl('redis://[::1]:6379').host).toBe('::1');
  });
});

describe('readInfo', () => {
  it('reads version, eviction policy and persistence', () => {
    const text = '# Server\r\nredis_version:7.2.6\r\n# Memory\r\nmaxmemory_policy:noeviction\r\naof_enabled:1\r\n';
    expect(readInfo(text)).toEqual({ version: '7.2.6', evictionPolicy: 'noeviction', evictionOk: true, persistenceOn: true });
  });

  it('only "noeviction" is safe', () => {
    for (const policy of ['allkeys-lru', 'volatile-lru', 'allkeys-random', 'volatile-ttl']) {
      expect(readInfo(`maxmemory_policy:${policy}`).evictionOk).toBe(false);
    }
  });

  it('gives null for what the host does not tell', () => {
    expect(readInfo('')).toEqual({ version: null, evictionPolicy: null, evictionOk: null, persistenceOn: null });
  });
});

describe('job rules', () => {
  it('runs a job only once (attempts: 1)', () => {
    expect(defaultJobOptions.attempts).toBe(1);
  });

  it('answers a ping and sends nothing', async () => {
    const result = await processOutreachJob({ name: JOB_PING, data: {} });
    expect(result.pong).toBe(true);
    expect(new Date(result.handledAt).toString()).not.toBe('Invalid Date');
  });

  it('fails loudly on a job it does not know', async () => {
    await expect(processOutreachJob({ name: 'mystery', data: {} })).rejects.toThrow('Unknown job type: mystery');
  });
});

// Starts a tiny separate Node program that only loads the settings
function loadSettings(redisUrl) {
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot, // Windows needs it
    NODE_ENV: 'test',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/x',
    JWT_SECRET: 'test-only-secret-that-is-longer-than-32-characters',
    SUPPRESSION_KEY: 'test-only-suppression-key-that-is-long-enough',
  };
  if (redisUrl !== undefined) env.REDIS_URL = redisUrl;
  return spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "const { env } = await import('./src/config/env.js'); console.log(env.redisUrl ? 'on' : 'off');"],
    { env, encoding: 'utf8', cwd: process.cwd() },
  );
}

describe('REDIS_URL setting', () => {
  it('is optional', () => {
    const result = loadSettings(undefined);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('off');
  });

  it('accepts redis:// and rediss://', () => {
    expect(loadSettings('redis://127.0.0.1:6379').stdout.trim()).toBe('on');
    expect(loadSettings('rediss://default:pw@x.upstash.io:6379').stdout.trim()).toBe('on');
  });

  it.each([
    ['http://127.0.0.1:6379', /must start with redis/],
    ['127.0.0.1:6379', /REDIS_URL/],
    ['redis://<host>:6379', /REDIS_URL/],
    ['redis://127.0.0.1:6379/abc', /database number/],
  ])('rejects %s', (value, message) => {
    const result = loadSettings(value);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(message);
  });

  it('never prints the password when it rejects an address', () => {
    const result = loadSettings('http://default:hunter2-password@x.example.com:6379');
    expect(result.status).toBe(1);
    expect(result.stderr + result.stdout).not.toContain('hunter2-password');
  });
});
