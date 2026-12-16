// What the worker does with each job. Kept free of Redis so it is easy to test

export const JOB_PING = 'ping';

export async function processOutreachJob(job) {
  switch (job.name) {
    case JOB_PING:
      // Proves that the worker is running and can reach Redis. Sends nothing
      return { pong: true, handledAt: new Date().toISOString() };
    default:
      // A job nobody knows how to handle must fail loudly, never be skipped quietly
      throw new Error(`Unknown job type: ${job.name}`);
  }
}
