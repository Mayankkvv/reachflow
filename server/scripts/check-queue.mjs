// Checks that Redis and the queue work. Run it with: npm run queue:check
// It adds one harmless "ping" job, runs a temporary worker for it, and prints only safe information
import { Queue, QueueEvents, Worker } from 'bullmq';
import { env } from '../src/config/env.js';
import { QUEUE_PREFIX, createDiagnosticClient, queueConnection, workerConnection } from '../src/config/redis.js';
import { readInfo } from '../src/services/queue.service.js';
import { defaultJobOptions } from '../src/queues/outreachQueue.js';
import { JOB_PING, processOutreachJob } from '../src/queues/processors.js';

if (!env.redisUrl) {
  console.error('Add REDIS_URL to server/.env (see SETUP_GUIDE.md), then run this again.');
  process.exit(1);
}

// A separate queue name, so the check never touches real jobs
const NAME = 'outreach-check';
const queue = new Queue(NAME, { connection: queueConnection(), prefix: QUEUE_PREFIX, defaultJobOptions });
queue.on('error', () => {}); // a failure is reported below
let client;
let worker;
let events;
let failed = false;

try {
  client = createDiagnosticClient();
  console.log(`Redis answers: ${await client.ping()}`);

  const info = readInfo(await client.info());
  console.log(`Redis version: ${info.version ?? 'unknown'}`);
  console.log(`Eviction policy: ${info.evictionPolicy ?? 'unknown'}${info.evictionOk === false ? '  <-- must be noeviction' : ''}`);
  console.log(`Append-only file (persistence): ${info.persistenceOn === null ? 'unknown' : info.persistenceOn ? 'on' : 'off  <-- queued jobs can be lost if Redis restarts'}`);

  worker = new Worker(NAME, processOutreachJob, { connection: workerConnection(), prefix: QUEUE_PREFIX });
  worker.on('error', () => {});

  const started = Date.now();
  events = new QueueEvents(NAME, { connection: workerConnection(), prefix: QUEUE_PREFIX });
  events.on('error', () => {});
  await events.waitUntilReady();
  const job = await queue.add(JOB_PING, { check: true });
  const result = await job.waitUntilFinished(events, 10_000);
  console.log(`Ping job completed in ${Date.now() - started} ms: pong=${result.pong}`);
  console.log(info.evictionOk === false ? '\nRedis works, but fix the eviction policy before real use.' : '\nAll good.');
  failed = info.evictionOk === false;
} catch (error) {
  failed = true;
  console.error(`Check failed: ${error.message.replace(/rediss?:\/\/\S+/gi, '[address hidden]')}`);
} finally {
  // Closing can wait forever when Redis is down, so give it a few seconds, then leave anyway
  const cleanup = (async () => {
    client?.disconnect();
    await worker?.close().catch(() => {});
    await events?.close().catch(() => {});
    await queue.obliterate({ force: true }).catch(() => {});
    await queue.close().catch(() => {});
  })();
  await Promise.race([cleanup, new Promise((resolve) => setTimeout(resolve, 3000))]);
  process.exit(failed ? 1 : 0);
}
