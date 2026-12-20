import { randomUUID } from 'node:crypto';
import { createDiagnosticClient, logRedisError } from '../config/redis.js';
import { JOB_PING, JOB_SEND } from '../queues/jobNames.js';
import { getOutreachQueue } from '../queues/outreachQueue.js';
import { AppError } from '../utils/AppError.js';

const REDIS_TIMEOUT_MS = 3000;
const PING_ID = /^ping_[0-9a-f-]{36}$/;

// Gives up after a few seconds so a request never hangs while Redis is slow
function withTimeout(promise, ms = REDIS_TIMEOUT_MS) {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Redis did not answer in time')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const unavailable = () => new AppError(503, 'The queue is not available right now. Try again in a moment');

function requireQueue() {
  const queue = getOutreachQueue();
  if (!queue) throw new AppError(503, 'The queue is not set up. Add REDIS_URL to server/.env');
  return queue;
}

// Pulls the few facts we need out of the text that Redis answers to INFO
export function readInfo(text) {
  const values = Object.fromEntries(
    String(text)
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith('#') && line.includes(':'))
      .map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)]),
  );
  const policy = values.maxmemory_policy ?? null;
  return {
    version: values.redis_version ?? null,
    evictionPolicy: policy,
    // BullMQ needs "noeviction": otherwise Redis may delete waiting jobs when it is full
    evictionOk: policy === null ? null : policy === 'noeviction',
    // Is the append-only file on? Without it a restart of Redis can lose queued jobs
    persistenceOn: values.aof_enabled === undefined ? null : values.aof_enabled === '1',
  };
}

// Some hosting services block INFO. The queue still works then, so this part is optional
async function readRedisInfo() {
  const client = createDiagnosticClient();
  try {
    return readInfo(await client.info());
  } catch {
    return { version: null, evictionPolicy: null, evictionOk: null, persistenceOn: null };
  } finally {
    client.disconnect();
  }
}

// Never returns Redis addresses, passwords or error details
export async function getQueueStatus() {
  const queue = getOutreachQueue();
  if (!queue) return { configured: false, connected: false };

  try {
    return await withTimeout(
      (async () => {
        const counts = await queue.getJobCounts('waiting', 'active', 'delayed', 'completed', 'failed');
        return { configured: true, connected: true, counts, redis: await readRedisInfo() };
      })(),
    );
  } catch (error) {
    logRedisError('status', error);
    return { configured: true, connected: false };
  }
}

// Puts one harmless "ping" job on the queue. The worker answers it
export async function enqueuePing(userId) {
  const queue = requireQueue();
  const jobId = `ping_${randomUUID()}`;
  try {
    // Wait until Redis answers BEFORE adding. Otherwise a job could be added later,
    // after the user was already told "not available"
    await withTimeout(queue.waitUntilReady());
    await withTimeout(queue.add(JOB_PING, { userId: String(userId) }, { jobId }));
  } catch (error) {
    logRedisError('ping', error);
    throw unavailable();
  }
  return { jobId };
}

// Only the user who made a ping can look at it
export async function getPing(userId, jobId) {
  const queue = requireQueue();
  if (!PING_ID.test(jobId)) throw new AppError(404, 'Job not found');

  let job;
  let state;
  try {
    job = await withTimeout(queue.getJob(jobId));
    if (job) state = await withTimeout(job.getState());
  } catch (error) {
    logRedisError('ping lookup', error);
    throw unavailable();
  }
  if (!job || job.name !== JOB_PING || job.data?.userId !== String(userId)) {
    throw new AppError(404, 'Job not found');
  }

  return {
    jobId,
    // waiting -> active -> completed (or failed)
    state,
    result: state === 'completed' ? job.returnvalue : null,
    failed: state === 'failed',
  };
}

// ---- Scheduled sends. The job is only a reminder: it carries two ids and nothing personal.
// The schedule in MongoDB decides whether anything is sent (D-049)

// Fails with 503 BEFORE anything is changed if the queue cannot take jobs right now
export async function assertQueueReady() {
  const queue = requireQueue();
  try {
    await withTimeout(queue.waitUntilReady());
  } catch (error) {
    logRedisError('queue ready', error);
    throw unavailable();
  }
}

// Adds the reminder for a schedule. The job id comes from the runId, so adding the same
// schedule twice is harmless: BullMQ ignores a second job with the same id
export async function enqueueSend({ _id, runId, sendAt }) {
  const queue = requireQueue();
  try {
    await withTimeout(queue.waitUntilReady());
    const delay = Math.max(0, new Date(sendAt).getTime() - Date.now());
    await withTimeout(queue.add(JOB_SEND, { scheduleId: String(_id), runId }, { jobId: `send_${runId}`, delay }));
  } catch (error) {
    logRedisError('schedule', error);
    throw unavailable();
  }
}

// null when there is no such job; otherwise delayed, waiting, active, completed or failed
export async function getSendJobState(runId) {
  const queue = requireQueue();
  const job = await withTimeout(queue.getJob(`send_${runId}`));
  return job ? withTimeout(job.getState()) : null;
}

// Best effort. A job that is left behind is harmless: without a matching schedule it does nothing
export async function removeSendJob(runId) {
  try {
    const queue = getOutreachQueue();
    const job = queue ? await withTimeout(queue.getJob(`send_${runId}`)) : null;
    await job?.remove();
  } catch (error) {
    logRedisError('remove job', error);
  }
}
