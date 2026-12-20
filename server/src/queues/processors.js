// What the worker does with each job

import { processSendJob } from '../services/schedule.service.js';
import { JOB_PING, JOB_SEND } from './jobNames.js';

export { JOB_PING, JOB_SEND };

export async function processOutreachJob(job) {
  switch (job.name) {
    case JOB_PING:
      // Proves that the worker is running and can reach Redis. Sends nothing
      return { pong: true, handledAt: new Date().toISOString() };
    case JOB_SEND:
      // A reminder that a scheduled email is due. The schedule in MongoDB decides what happens
      return processSendJob(job);
    default:
      // A job nobody knows how to handle must fail loudly, never be skipped quietly
      throw new Error(`Unknown job type: ${job.name}`);
  }
}
