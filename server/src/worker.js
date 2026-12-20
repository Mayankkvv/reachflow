// The worker: a second program that runs next to the API (npm run worker).
// It takes jobs from the queue one at a time:
//   ping : proves the worker and Redis work. Sends nothing
//   send : a reminder that an email the user scheduled is due. The schedule in MongoDB decides
//          what happens, and the same safety checks as a click on Send run first
import { Worker } from 'bullmq';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { QUEUE_PREFIX, logRedisError, workerConnection } from './config/redis.js';
import { OUTREACH_QUEUE } from './queues/outreachQueue.js';
import { processOutreachJob } from './queues/processors.js';
import { reconcileSchedules } from './services/schedule.service.js';

if (!env.redisUrl) {
  console.error('The worker needs Redis. Add REDIS_URL to server/.env (see SETUP_GUIDE.md), then start it again.');
  process.exit(1);
}

// The worker reads and updates schedules, drafts and messages, so it needs the database too
try {
  await connectDB(env.mongoUri);
} catch (error) {
  console.error('Could not connect to MongoDB:', error.message);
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
worker.on('completed', (job, result) => {
  const detail = result?.outcome ?? result?.skipped;
  console.log(`Job ${job.id} (${job.name}) completed${detail ? `: ${detail}` : ''}`);
});
worker.on('failed', (job, error) => console.error(`Job ${job?.id} (${job?.name}) failed: ${error.message}`));
// A "stalled" job is one whose worker disappeared while it was running
worker.on('stalled', (jobId) => console.warn(`Job ${jobId} stalled`));

// Makes the queue match MongoDB: re-adds reminders Redis lost, settles schedules a stopped worker
// left behind. Runs now and every 5 minutes. Never two at the same time
let checking = false;
async function check() {
  if (checking) return;
  checking = true;
  try {
    const result = await reconcileSchedules();
    if (result.requeued || result.missed || result.settled || result.errors) {
      console.log(
        `Schedule check: ${result.requeued} re-added, ${result.missed} missed, ${result.settled} settled, ${result.errors} problems`
      );
    }
  } catch (error) {
    console.error('Schedule check failed:', error.name);
  } finally {
    checking = false;
  }
}
await check();
const timer = setInterval(check, 5 * 60 * 1000);

console.log('ReachFlow worker waiting for jobs. Press Ctrl+C to stop');

// Ctrl+C or a host restart: finish the job in progress, then close.
// Killing the worker in the middle of a job would leave it "stalled" for ~30 seconds
let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received. Finishing the current job...`);
  clearInterval(timer);
  try {
    await worker.close();
    await disconnectDB();
  } catch (error) {
    console.error('Worker did not close cleanly:', error.message);
  }
  process.exit(0);
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => shutdown(signal));
