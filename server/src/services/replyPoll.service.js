import { GmailAccount } from '../models/GmailAccount.js';
import { Message } from '../models/Message.js';
import { Outreach } from '../models/Outreach.js';
import { Reply } from '../models/Reply.js';
import { getAccessToken } from './gmail.service.js';
import { READ_SCOPE } from './google.service.js';
import { recordThread } from './reply.service.js';

// How gently the worker looks for replies (D-064)
export const POLL_EVERY_MS = 10 * 60 * 1000; // how often the worker wakes up
export const RECHECK_AFTER_MS = 30 * 60 * 1000; // one thread is asked about at most this often
export const LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000; // emails older than this are no longer watched
export const MAX_THREADS_PER_RUN = 30; // Gmail calls per wake-up, all users together
const PAUSE_MS = 250; // a short rest between two Gmail calls

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Looks for replies to emails ReachFlow sent, for people who have not answered yet.
// Only TRACKED threads are touched: the Gmail thread id saved when ReachFlow sent the email (D-061).
// Read-only toward Gmail. It saves Reply rows and nothing else: no stage, no follow-up, no Do Not
// Contact (that is Step 35, D-063). Never throws: one user's trouble must not stop the others
export async function pollReplies({ now = new Date(), pauseMs = PAUSE_MS } = {}) {
  const summary = { checked: 0, added: 0, skipped: 0, errors: 0 };

  // Only accounts that are connected AND allowed to read headers
  const accounts = await GmailAccount.find({ status: 'connected', scopes: READ_SCOPE });
  const userIds = accounts.map((account) => account.user);
  if (userIds.length === 0) return summary;

  const dueBefore = new Date(now.getTime() - RECHECK_AFTER_MS);
  const due = [{ replyCheckedAt: { $exists: false } }, { replyCheckedAt: null }, { replyCheckedAt: { $lt: dueBefore } }];

  const candidates = await Message.find({
    user: { $in: userIds },
    kind: 'initial',
    status: 'sent',
    gmailThreadId: { $exists: true, $ne: null },
    sentAt: { $gte: new Date(now.getTime() - LOOKBACK_MS) },
    $or: due,
  })
    .sort({ replyCheckedAt: 1 })
    .limit(MAX_THREADS_PER_RUN * 3);
  if (candidates.length === 0) return summary;

  // Stop watching a person once they replied or the email bounced, or when they are no longer
  // simply "sent" (declined, Do Not Contact...)
  const outreachIds = candidates.map((message) => message.outreach);
  const [outreachRows, finished] = await Promise.all([
    Outreach.find({ _id: { $in: outreachIds }, stage: 'sent' }),
    Reply.find({ outreach: { $in: outreachIds }, kind: { $in: ['reply', 'bounce'] } }),
  ]);
  const watching = new Map(outreachRows.map((row) => [String(row._id), row]));
  const done = new Set(finished.map((row) => String(row.outreach)));

  const accountByUser = new Map(accounts.map((account) => [String(account.user), account]));
  const failedUsers = new Set();
  let calls = 0;

  for (const sent of candidates) {
    if (calls >= MAX_THREADS_PER_RUN) break;
    const userKey = String(sent.user);
    const outreach = watching.get(String(sent.outreach));
    if (!outreach || done.has(String(sent.outreach)) || failedUsers.has(userKey)) {
      summary.skipped += 1;
      continue;
    }

    // Claim the thread first with one conditional update, so a second worker (or the button) does
    // not ask Gmail about it again at the same time
    const claimed = await Message.updateOne({ _id: sent._id, user: sent.user, $or: due }, { $set: { replyCheckedAt: now } });
    if (!claimed.modifiedCount) {
      summary.skipped += 1;
      continue;
    }

    try {
      const { accessToken, account } = await getAccessToken(sent.user);
      calls += 1;
      const result = await recordThread({ userId: sent.user, outreach, sent, accessToken, account: account ?? accountByUser.get(userKey) });
      summary.checked += 1;
      summary.added += result.added;
    } catch (error) {
      // Gmail refused or failed (or the connection ended): leave this user alone until the next wake-up
      summary.errors += 1;
      failedUsers.add(userKey);
      console.error(`Reply check failed: ${error.status ?? error.name}`);
    }
    if (pauseMs > 0) await pause(pauseMs);
  }

  return summary;
}
