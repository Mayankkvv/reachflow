import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { Draft } from '../models/Draft.js';
import { Message } from '../models/Message.js';
import { Outreach } from '../models/Outreach.js';
import { Schedule } from '../models/Schedule.js';
import { AppError } from '../utils/AppError.js';
import { findCampaign } from './campaign.service.js';
import { syncAfterSend } from './delivery.service.js';
import { findOutreach } from './draft.service.js';
import { assertQueueReady, enqueueSend, getSendJobState, removeSendJob } from './queue.service.js';
import { loadSendContext, sendScheduled } from './send.service.js';

// At least this far ahead: the user gets a moment to change their mind
export const MIN_LEAD_MS = 2 * 60 * 1000;
// At most this far ahead. While the Google app is in Testing mode, Gmail access ends after 7 days
export const MAX_LEAD_MS = 7 * 24 * 60 * 60 * 1000;
// A reminder may arrive a few seconds early if two clocks differ a little
export const EARLY_SLACK_MS = 60 * 1000;
// If the worker was off and the time passed by more than this, the email is NOT sent late
export const LATE_LIMIT_MS = 60 * 60 * 1000;
// A schedule that says "running" for this long belongs to a worker that stopped
export const STUCK_RUNNING_MS = 10 * 60 * 1000;

const conflict = (message, errors) => new AppError(409, message, errors);
const event = (status, note) => ({ status, at: new Date(), note: note?.slice(0, 200) });

// What the browser may see
function toPublicSchedule(row) {
  return {
    status: row.status,
    sendAt: row.sendAt,
    draftVersion: row.draftVersion,
    outcome: row.outcome ?? null,
    note: row.note ?? '',
    // Only a schedule that is still waiting can be cancelled
    canCancel: row.status === 'scheduled',
    history: (row.events ?? []).map(({ status, at, note }) => ({ status, at, note: note ?? '' })),
  };
}

// A schedule that ended without sending hands the draft and the person back as "approved",
// so nothing stays frozen. Both updates are conditional, so repeating them changes nothing
async function revertToApproved(row) {
  await Draft.findOneAndUpdate(
    { _id: row.draft, user: row.user, status: 'scheduled' },
    { $set: { status: 'approved' }, $push: { statusHistory: { status: 'approved', at: new Date() } } }
  );
  await Outreach.updateOne({ _id: row.outreach, user: row.user, stage: 'scheduled' }, { $set: { stage: 'approved' } });
}

// Gives up a schedule that was just claimed (the draft changed, or the queue refused it)
async function abandon(row, note) {
  const cancelled = await Schedule.findOneAndUpdate(
    { _id: row._id, runId: row.runId, status: 'scheduled' },
    { $set: { status: 'cancelled', note }, $push: { events: event('cancelled', note) } },
    { new: true }
  );
  if (cancelled) await revertToApproved(row).catch((error) => console.error('[schedule] could not revert', error.name));
}

// The schedule for this person, or null. Also puts a draft and a person back to "approved"
// if a finished schedule did not manage to do it (the update after it can fail)
export async function getSchedule(userId, campaignId, outreachId) {
  const campaign = await findCampaign(userId, campaignId);
  const outreach = await findOutreach(userId, campaign, outreachId);

  const row = await Schedule.findOne({ user: userId, outreach: outreach._id, kind: 'initial' });
  if (!row) return null;

  const endedWithoutSending =
    ['cancelled', 'missed'].includes(row.status) || (row.status === 'done' && row.outcome !== 'sent');
  if (endedWithoutSending && outreach.stage === 'scheduled') {
    try {
      await revertToApproved(row);
    } catch (error) {
      console.error('[schedule] could not repair the draft and stage', error.name);
    }
  }
  return toPublicSchedule(row);
}

// The user approves "send this draft at this time". Nothing is sent now.
// Every check of a normal send runs now, and runs AGAIN when the time comes
export async function createSchedule(userId, campaignId, outreachId, draftId, sendAtText) {
  const sendAt = new Date(sendAtText);
  const lead = sendAt.getTime() - Date.now();
  if (Number.isNaN(lead)) throw new AppError(400, 'That is not a valid date and time');
  if (lead < MIN_LEAD_MS) throw new AppError(400, 'Choose a time at least 2 minutes from now');
  if (lead > MAX_LEAD_MS) {
    throw new AppError(
      400,
      'Choose a time within the next 7 days. (While the Google app is in Testing mode, Gmail access ends after 7 days)'
    );
  }

  // Nothing is changed if the queue cannot take the job
  await assertQueueReady();

  // The chosen time must be inside the sending hours and on a day that is not full
  const context = await loadSendContext(userId, campaignId, outreachId, draftId, { at: sendAt, enforceWindow: true });
  const { campaign, outreach, draft, contact, problems } = context;
  if (problems.length > 0) {
    throw conflict(
      'This email cannot be scheduled yet',
      problems.map((message) => ({ field: 'problems', message }))
    );
  }

  // 1. Take the one schedule this person may have. The unique index stops a second one
  const runId = randomUUID();
  const fields = {
    campaign: campaign._id,
    contact: contact._id,
    draft: draft._id,
    draftVersion: draft.version,
    sendAt,
    status: 'scheduled',
    runId,
  };
  const note = `for ${sendAt.toISOString()}`;

  // A cancelled, missed or finished schedule is reused: its history stays
  let row = await Schedule.findOneAndUpdate(
    { user: userId, outreach: outreach._id, kind: 'initial', status: { $in: ['cancelled', 'missed', 'done'] } },
    { $set: fields, $unset: { outcome: '', note: '', startedAt: '' }, $push: { events: event('scheduled', note) } },
    { new: true }
  );
  if (!row) {
    try {
      row = await Schedule.create({
        user: userId,
        outreach: outreach._id,
        kind: 'initial',
        ...fields,
        events: [event('scheduled', note)],
      });
    } catch (error) {
      if (error.code === 11000) throw conflict('This person already has a scheduled or running send');
      throw error;
    }
  }

  // 2. Freeze the draft: only a draft that is still the approved one, with the same approval, moves on
  const moved = await Draft.findOneAndUpdate(
    { _id: draft._id, user: userId, status: 'approved', 'approval.hash': draft.approval.hash },
    { $set: { status: 'scheduled' }, $push: { statusHistory: { status: 'scheduled', at: new Date() } } }
  );
  if (!moved) {
    await abandon(row, 'the draft changed while scheduling');
    throw conflict('The draft changed while you were scheduling. Refresh and try again');
  }
  await Outreach.updateOne({ _id: outreach._id, user: userId, stage: 'approved' }, { $set: { stage: 'scheduled' } });

  // 3. Put the reminder in the queue. If that fails, everything above is undone
  try {
    await enqueueSend(row);
  } catch (error) {
    await abandon(row, 'the queue did not take the job');
    throw error;
  }

  return toPublicSchedule(row);
}

// The user changes their mind. Works only while the schedule is still waiting.
// Even if the job cannot be removed from Redis, it can no longer send anything: the worker
// only sends a schedule that still says "scheduled" in MongoDB
export async function cancelSchedule(userId, campaignId, outreachId) {
  const campaign = await findCampaign(userId, campaignId);
  const outreach = await findOutreach(userId, campaign, outreachId);

  const row = await Schedule.findOne({ user: userId, outreach: outreach._id, kind: 'initial' });
  if (!row) throw new AppError(404, 'This person has no scheduled email');

  const cancelled = await Schedule.findOneAndUpdate(
    { _id: row._id, user: userId, runId: row.runId, status: 'scheduled' },
    { $set: { status: 'cancelled', note: 'you cancelled it' }, $push: { events: event('cancelled', 'you cancelled it') } },
    { new: true }
  );
  if (!cancelled) {
    throw conflict(
      row.status === 'running'
        ? 'This email is being sent right now, so it cannot be cancelled'
        : `Nothing to cancel: this schedule is ${row.status}`
    );
  }

  await revertToApproved(cancelled);
  await removeSendJob(cancelled.runId);
  return toPublicSchedule(cancelled);
}

// ---- The worker side

// Ends a running schedule. Only works while it still says "running"
async function finish(row, outcome, note, message = null) {
  const done = await Schedule.findOneAndUpdate(
    { _id: row._id, runId: row.runId, status: 'running' },
    { $set: { status: 'done', outcome, note }, $push: { events: event('done', `${outcome}: ${note}`) } },
    { new: true }
  );
  if (!done) return null;

  if (outcome !== 'sent') {
    await revertToApproved(row);
  } else if (message) {
    // Used when a stopped worker is settled: the email left, so make draft and person "sent"
    try {
      await syncAfterSend(row.user, message, message.sentAt ?? new Date());
    } catch (error) {
      console.error('[schedule] sent, but the draft or stage was not updated', error.name);
    }
  }
  return done;
}

// "from" is where the schedule is now: waiting (found by the check) or running (the reminder arrived late)
async function markMissed(row, from = 'scheduled') {
  const note = 'The worker was not running at the scheduled time (over an hour late). Nothing was sent';
  const missed = await Schedule.findOneAndUpdate(
    { _id: row._id, runId: row.runId, status: from },
    { $set: { status: 'missed', note }, $push: { events: event('missed', note) } },
    { new: true }
  );
  if (missed) await revertToApproved(row);
  return Boolean(missed);
}

// What the send record says about a schedule whose worker stopped or failed in the middle
async function outcomeFromMessage(row) {
  const message = await Message.findOne({ user: row.user, outreach: row.outreach, kind: 'initial' });
  // A "failed" record from an EARLIER attempt does not belong to this run
  const thisRun = message && (message.status !== 'failed' || !row.startedAt || message.updatedAt >= row.startedAt);

  if (thisRun && message.status === 'sent') return { outcome: 'sent', note: 'accepted by Gmail', message };
  if (thisRun && ['sending', 'unknown'].includes(message.status)) {
    return { outcome: 'unknown', note: 'It may have been sent. Check your Gmail Sent folder' };
  }
  if (thisRun && message.status === 'failed') {
    return { outcome: 'refused', note: 'Gmail refused the email. Nothing was sent' };
  }
  return { outcome: 'blocked', note: 'Something stopped the send before it started. Nothing was sent' };
}

// Runs when the reminder arrives. Everything it needs is in MongoDB; the job only has two ids
export async function processSendJob(job) {
  const { scheduleId, runId } = job.data ?? {};
  if (!mongoose.isValidObjectId(scheduleId) || typeof runId !== 'string') {
    throw new Error('A send job needs a scheduleId and a runId');
  }

  // The claim. Only one worker, once, and only for the current run of a schedule that still waits.
  // A cancelled schedule, an old job, or a second copy of the job all stop here
  const now = new Date();
  const row = await Schedule.findOneAndUpdate(
    { _id: scheduleId, runId, status: 'scheduled' },
    { $set: { status: 'running', startedAt: now }, $push: { events: event('running', 'the worker picked it up') } },
    { new: true }
  );
  if (!row) return { skipped: 'not scheduled' };

  // Early (the clocks differ by more than a minute): hand it back. The next check re-adds the job
  if (row.sendAt.getTime() - now.getTime() > EARLY_SLACK_MS) {
    await Schedule.updateOne(
      { _id: row._id, runId, status: 'running' },
      { $set: { status: 'scheduled' }, $unset: { startedAt: '' } }
    );
    return { skipped: 'too early' };
  }

  // Far too late: the user chose that time for a reason, so it is not sent now
  if (now.getTime() - row.sendAt.getTime() > LATE_LIMIT_MS) {
    await markMissed(row, 'running');
    return { skipped: 'missed' };
  }

  let result;
  try {
    result = await sendScheduled(String(row.user), row);
  } catch (error) {
    // Something unexpected. The send record tells what really happened
    console.error('[schedule] unexpected error while sending', error.name);
    result = await outcomeFromMessage(row);
  }

  await finish(row, result.outcome, result.note, result.message);
  return { outcome: result.outcome };
}

// Makes the queue match MongoDB. Runs when the worker starts and every few minutes.
//  - a schedule that waits but has no job (Redis lost its data, or the job failed): the job is added again.
//    Adding is safe to repeat: the job id comes from the runId, and the claim lets only one run send
//  - a schedule that is over an hour late: marked missed, nothing is sent
//  - a schedule stuck in "running" (the worker stopped): settled from the send record
export async function reconcileSchedules({ now = new Date() } = {}) {
  const summary = { requeued: 0, missed: 0, settled: 0, errors: 0 };

  const waiting = await Schedule.find({ status: 'scheduled' }).limit(500);
  for (const row of waiting) {
    try {
      if (now.getTime() - row.sendAt.getTime() > LATE_LIMIT_MS) {
        if (await markMissed(row)) summary.missed += 1;
        continue;
      }
      const state = await getSendJobState(row.runId);
      if (['delayed', 'waiting', 'active', 'prioritized'].includes(state)) continue;
      if (state) await removeSendJob(row.runId); // finished or failed, yet the schedule still waits
      await enqueueSend(row);
      summary.requeued += 1;
    } catch (error) {
      summary.errors += 1;
      console.error('[schedule] reconcile problem', error.name);
    }
  }

  const stuck = await Schedule.find({
    status: 'running',
    startedAt: { $lt: new Date(now.getTime() - STUCK_RUNNING_MS) },
  }).limit(100);
  for (const row of stuck) {
    try {
      const { outcome, note, message } = await outcomeFromMessage(row);
      if (await finish(row, outcome, note, message)) summary.settled += 1;
    } catch (error) {
      summary.errors += 1;
      console.error('[schedule] could not settle a stuck send', error.name);
    }
  }

  return summary;
}
