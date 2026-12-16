import { Redis } from 'ioredis';
import { env } from './env.js';

// All ReachFlow keys in Redis start with this word, so they never mix with other apps
export const QUEUE_PREFIX = 'reachflow';

export function isRedisConfigured() {
  return Boolean(env.redisUrl);
}

// Turns redis://user:password@host:6379/0 into the options ioredis understands.
// "rediss://" (two s) means a secure (TLS) connection, which cloud providers use
export function parseRedisUrl(url) {
  const address = new URL(url);
  const database = address.pathname.length > 1 ? Number(address.pathname.slice(1)) : 0;

  const options = {
    // An IPv6 address arrives as [::1]; ioredis wants it without the brackets
    host: address.hostname.replace(/^\[|\]$/g, ''),
    port: address.port ? Number(address.port) : 6379,
    db: database,
  };
  if (address.username) options.username = decodeURIComponent(address.username);
  if (address.password) options.password = decodeURIComponent(address.password);
  if (address.protocol === 'rediss:') options.tls = {};
  return options;
}

// The API only adds jobs and reads counts. If Redis is down it must fail at once
// (so a request gets an error) instead of waiting in memory for Redis to come back
export function queueConnection() {
  return { ...parseRedisUrl(env.redisUrl), enableOfflineQueue: false, maxRetriesPerRequest: 1 };
}

// The worker waits for jobs for a long time, so it must never give up on a command
export function workerConnection() {
  return { ...parseRedisUrl(env.redisUrl), maxRetriesPerRequest: null };
}

// A short-lived connection of our own for questions BullMQ does not answer (PING and INFO).
// It does not try again when the connection fails: the caller gets the error at once.
// Always close it with client.disconnect()
export function createDiagnosticClient() {
  const client = new Redis({
    ...parseRedisUrl(env.redisUrl),
    connectTimeout: 3000,
    retryStrategy: () => null,
  });
  client.on('error', () => {}); // the failure reaches the caller through the command
  return client;
}

// A broken Redis repeats the same error many times a second. Print it once in a while,
// and never print anything that looks like an address (it may contain the password)
let lastLoggedAt = 0;

// Lets tests start with a clean slate
export function resetRedisErrorLog() {
  lastLoggedAt = 0;
}

export function logRedisError(where, error) {
  const now = Date.now();
  if (now - lastLoggedAt < 30_000) return;
  lastLoggedAt = now;
  const text = String(error?.message ?? error).replace(/rediss?:\/\/\S+/gi, '[address hidden]');
  console.error(`Redis problem (${where}): ${error?.code ? `${error.code}: ` : ''}${text}`);
}
