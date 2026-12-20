import { Draft } from '../models/Draft.js';
import { Message } from '../models/Message.js';
import { Outreach } from '../models/Outreach.js';
import { AppError } from '../utils/AppError.js';
import { findCampaign } from './campaign.service.js';
import { findOutreach } from './draft.service.js';

// A send claims its record, then calls Gmail (30 seconds at most). A record that still says
// "sending" after this long is not a send in progress any more: the server stopped midway
export const STALE_SENDING_MS = 5 * 60 * 1000;

const conflict = (message) => new AppError(409, message);

// After Gmail accepted an email, the draft and the person are set to "sent".
// Both updates are conditional, so running them twice changes nothing the second time
export async function syncAfterSend(userId, message, sentAt) {
  await Draft.findOneAndUpdate(
    { _id: message.draft, user: userId, status: { $in: ['approved', 'scheduled'] } },
    { $set: { status: 'sent' }, $push: { statusHistory: { status: 'sent', at: sentAt } } }
  );
  await Outreach.updateOne(
    { _id: message.outreach, user: userId, stage: { $in: ['approved', 'scheduled'] } },
    { $set: { stage: 'sent' } }
  );
}

const lastEventAt = (message) => message.events?.at(-1)?.at ?? message.updatedAt ?? null;

// When this attempt was claimed (the newest "sending" event)
function claimedAt(message) {
  const claims = (message.events ?? []).filter((event) => event.status === 'sending');
  return claims.at(-1)?.at ?? message.createdAt ?? null;
}

const isStale = (message) => {
  const at = lastEventAt(message);
  return at ? Date.now() - new Date(at).getTime() > STALE_SENDING_MS : true;
};

// What the browser may see about the send record: never the Gmail ids
function toDelivery(message) {
  const needsCheck = ['unknown', 'sending'].includes(message.status);
  const inProgress = message.status === 'sending' && !isStale(message);

  return {
    status: message.status,
    from: message.from,
    to: message.to,
    subject: message.subject,
    sentAt: message.sentAt ?? null,
    at: lastEventAt(message),
    needsCheck,
    inProgress,
    canResolve: needsCheck && !inProgress,
  };
}

// What happened to this person's email, if anything. Also repairs a person whose email
// was accepted by Gmail but whose draft or stage was not updated afterwards
export async function getDelivery(userId, campaignId, outreachId) {
  const campaign = await findCampaign(userId, campaignId);
  const outreach = await findOutreach(userId, campaign, outreachId);

  const message = await Message.findOne({ user: userId, outreach: outreach._id, kind: 'initial' });
  if (!message) return null;

  if (message.status === 'sent' && ['approved', 'scheduled'].includes(outreach.stage)) {
    try {
      await syncAfterSend(userId, message, message.sentAt ?? new Date());
    } catch (error) {
      console.error('[delivery] could not repair the draft and stage', error.name);
    }
  }

  return toDelivery(message);
}

// The user looked in their Gmail Sent folder and tells us what they found.
// This is the only way out of "unknown" (or a send that never finished). ReachFlow cannot
// look in the mailbox itself: it only has the permission to send
export async function resolveDelivery(userId, campaignId, outreachId, outcome) {
  const campaign = await findCampaign(userId, campaignId);
  const outreach = await findOutreach(userId, campaign, outreachId);

  const message = await Message.findOne({ user: userId, outreach: outreach._id, kind: 'initial' });
  if (!message) throw new AppError(404, 'No email was sent or tried for this person');

  if (!['unknown', 'sending'].includes(message.status)) {
    throw conflict('Nothing to confirm here: this email is already settled. Reload the page');
  }
  if (message.status === 'sending' && !isStale(message)) {
    throw conflict('A send is still in progress. Wait a few minutes, reload the page and look again');
  }

  const now = new Date();
  const markedSent = outcome === 'sent';

  // Only changes the record if it still says what we just read, so two clicks cannot disagree
  const updated = await Message.findOneAndUpdate(
    { _id: message._id, user: userId, status: message.status },
    {
      $set: markedSent ? { status: 'sent', sentAt: claimedAt(message) ?? now } : { status: 'failed' },
      $push: {
        events: {
          status: markedSent ? 'sent' : 'failed',
          at: now,
          note: markedSent
            ? 'you confirmed it was sent (found in Gmail Sent folder)'
            : 'you confirmed it was not sent (not in Gmail Sent folder)',
        },
      },
    },
    { new: true }
  );
  if (!updated) throw conflict('This email was just updated. Reload the page');

  if (markedSent) {
    try {
      await syncAfterSend(userId, updated, updated.sentAt ?? now);
    } catch (error) {
      // The record is the proof. The next time the page loads, getDelivery repairs the rest
      console.error('[delivery] marked as sent, but the draft or stage was not updated', error.name);
    }
  }

  return toDelivery(updated);
}
