import { Message } from '../models/Message.js';
import { Reply } from '../models/Reply.js';
import { AppError } from '../utils/AppError.js';
import { classifyMessage } from '../utils/replyClassify.js';
import { findCampaign } from './campaign.service.js';
import { findOutreach } from './draft.service.js';
import { getAccessToken, getGmailStatus } from './gmail.service.js';
import { getThreadMetadata } from './google.service.js';

// What the browser may see. Never the Gmail ids
function toPublicReply(reply) {
  return {
    id: String(reply._id),
    kind: reply.kind,
    fromAddress: reply.fromAddress,
    receivedAt: reply.receivedAt ?? null,
    detectedAt: reply.detectedAt,
  };
}

const sortedByTime = (replies) =>
  [...replies].sort((a, b) => new Date(a.receivedAt ?? a.detectedAt) - new Date(b.receivedAt ?? b.detectedAt));

async function listReplies(userId, outreach) {
  const rows = await Reply.find({ user: userId, outreach: outreach._id });
  return sortedByTime(rows).map(toPublicReply);
}

// What has been found so far for one person. Reads our own database only
export async function getReplies(userId, campaignId, outreachId) {
  const campaign = await findCampaign(userId, campaignId);
  const outreach = await findOutreach(userId, campaign, outreachId);
  const sent = await Message.findOne({ user: userId, outreach: outreach._id, kind: 'initial', status: 'sent' });
  return { replies: await listReplies(userId, outreach), lastCheckedAt: sent?.replyCheckedAt ?? null };
}

// Asks Gmail about the ONE thread of the email ReachFlow sent to this person.
// Read-only toward Gmail, and it changes nothing else: no stage, no follow-up, no Do Not Contact.
// (Those effects arrive in Step 35, after the user has seen what this finds)
export async function checkReplies(userId, campaignId, outreachId) {
  const campaign = await findCampaign(userId, campaignId);
  const outreach = await findOutreach(userId, campaign, outreachId);

  const sent = await Message.findOne({ user: userId, outreach: outreach._id, kind: 'initial', status: 'sent' });
  if (!sent?.gmailThreadId) {
    throw new AppError(409, 'There is no sent email to check for this person yet');
  }

  const gmail = await getGmailStatus(userId);
  if (!gmail.configured) throw new AppError(409, 'Gmail is not set up on this server');
  if (!gmail.account) throw new AppError(409, 'Connect Gmail first');
  if (gmail.account.status !== 'connected') throw new AppError(409, 'Gmail access ended. Reconnect Gmail');
  if (!gmail.account.canRead) {
    throw new AppError(409, 'Reply checking needs one more Gmail permission. Disconnect and connect Gmail again');
  }

  const { accessToken, account } = await getAccessToken(userId);
  const result = await recordThread({ userId, outreach, sent, accessToken, account });
  await Message.updateOne({ _id: sent._id, user: userId }, { $set: { replyCheckedAt: result.checkedAt } });
  return { ...result, replies: await listReplies(userId, outreach) };
}

// Asks Gmail about ONE saved thread and saves what came back. Shared by the button above and by
// the worker's polling (replyPoll.service.js), so both classify and store in exactly the same way.
// Returns { found, added, checkedAt }. Throws if Gmail refuses or fails (never "no reply")
export async function recordThread({ userId, outreach, sent, accessToken, account }) {
  const thread = await getThreadMetadata(accessToken, sent.gmailThreadId);
  const checkedAt = new Date();
  if (!thread.found) return { checkedAt, found: false, added: 0 };

  // Our own address, both as connected now and as used for the email
  const mine = [account.email, sent.from];
  let added = 0;

  for (const item of thread.messages) {
    const result = classifyMessage(item, mine);
    if (!result) continue;

    // Upsert: the same Gmail message found again changes nothing
    const written = await Reply.updateOne(
      { user: userId, gmailMessageId: item.id },
      {
        $setOnInsert: {
          user: userId,
          outreach: outreach._id,
          campaign: outreach.campaign,
          contact: outreach.contact,
          gmailThreadId: sent.gmailThreadId,
          gmailMessageId: item.id,
          kind: result.kind,
          fromAddress: result.fromAddress,
          receivedAt: item.internalDate ?? undefined,
          detectedAt: checkedAt,
        },
      },
      { upsert: true }
    );
    if (written.upsertedCount > 0) added += 1;
  }

  return { checkedAt, found: true, added };
}
