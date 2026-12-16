import { Queue } from 'bullmq';
import { QUEUE_PREFIX, isRedisConfigured, logRedisError, queueConnection } from '../config/redis.js';

// One queue for everything about sending outreach. Step 27 only puts a harmless
// "ping" job on it. Real sending arrives in later steps
export const OUTREACH_QUEUE = 'outreach';

export const defaultJobOptions = {
  // A job that failed is NEVER run again by itself. For a job that sends email,
  // a second try could mean a second email to the same person
  attempts: 1,
  // BullMQ keeps jobs forever unless told otherwise. Keep a few finished ones for a
  // short while, and more failed ones for longer so a problem can be investigated
  removeOnComplete: { age: 60 * 60, count: 100 },
  removeOnFail: { age: 7 * 24 * 60 * 60, count: 1000 },
};

let queue;

// Created the first time it is needed. Returns null when Redis is not set up
export function getOutreachQueue() {
  if (!isRedisConfigured()) return null;

  if (!queue) {
    queue = new Queue(OUTREACH_QUEUE, {
      connection: queueConnection(),
      prefix: QUEUE_PREFIX,
      defaultJobOptions,
    });
    // Without this handler a lost connection would crash the whole server
    queue.on('error', (error) => logRedisError('queue', error));
  }
  return queue;
}

export async function closeOutreachQueue() {
  if (!queue) return;
  const closing = queue;
  queue = undefined;
  await closing.close();
}
