// The worker: a second program that runs next to the API (npm run worker).
// It takes jobs from the queue one at a time. In Step 27 the only job is "ping",
// which sends nothing. Sending email arrives in a later step
import { Worker } from 'bullmq';
import { env } from './config/env.js';
import { QUEUE_PREFIX, logRedisError, workerConnection } from './config/redis.js';
import { OUTREACH_QUEUE } from './queues/outreachQueue.js';
import { processOutreachJob } from './queues/processors.js';

if (!env.redisUrl) {
  console.error('The worker needs Redis. Add REDIS_URL to server/.env (see SETUP_GUIDE.md), then start it again.');
  process.exit(1);
}

const worker = new Worker(OUTREACH_QUEUE, processOutreachJob, {
  connection: workerConnection(),
  prefix: QUEUE_PREFIX,
  // One job at a time. Sending several emails at once is never needed
  concurrency: 1,
});

// Without this handler a lost connection would crash the worker
worker.on('error', (error) => logRedisError('worker', error));

// Only ids and names are printed, never what is inside a job (it may hold personal data later)
worker.on('completed', (job) => console.log(`Job ${job.id} (${job.name}) completed`));
worker.on('failed', (job, error) => console.error(`Job ${job?.id} (${job?.name}) failed: ${error.message}`));
// A "stalled" job is one whose worker disappeared while it was running
worker.on('stalled', (jobId) => console.warn(`Job ${jobId} stalled`));

console.log('ReachFlow worker waiting for jobs. Press Ctrl+C to stop');

// Ctrl+C or a host restart: finish the job in progress, then close.
// Killing the worker in the middle of a job would leave it "stalled" for ~30 seconds
let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received. Finishing the current job...`);
  try {
    await worker.close();
  } catch (error) {
    console.error('Worker did not close cleanly:', error.message);
  }
  process.exit(0);
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => shutdown(signal));
