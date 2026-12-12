import { createHmac } from 'node:crypto';
import { env } from '../config/env.js';
import { Suppression } from '../models/Suppression.js';

// A keyed fingerprint of an email. The same address always gives the same
// value, but without SUPPRESSION_KEY it cannot be turned back into the address
export function hashEmail(email) {
  return createHmac('sha256', env.suppressionKey)
    .update(email.trim().toLowerCase())
    .digest('hex');
}

// Which of these emails are on this user's Do Not Contact list?
export async function findSuppressed(userId, emails) {
  const byHash = new Map(emails.map((email) => [hashEmail(email), email.trim().toLowerCase()]));
  if (byHash.size === 0) return new Set();

  const rows = await Suppression.find({
    user: userId,
    emailHash: { $in: [...byHash.keys()] },
  }).select('emailHash');

  return new Set(rows.map((row) => byHash.get(row.emailHash)));
}

export async function isSuppressed(userId, email) {
  const blocked = await findSuppressed(userId, [email]);
  return blocked.has(email.trim().toLowerCase());
}

// Safe to call twice: the second call changes nothing
export async function addSuppression(userId, email, reason) {
  try {
    await Suppression.updateOne(
      { user: userId, emailHash: hashEmail(email) },
      { $setOnInsert: { reason } },
      { upsert: true }
    );
  } catch (error) {
    // 11000: two requests added the same person at the same moment. That is fine
    if (error.code !== 11000) throw error;
  }
}

// Returns true if something was removed
export async function removeSuppression(userId, email) {
  const result = await Suppression.deleteOne({ user: userId, emailHash: hashEmail(email) });
  return result.deletedCount > 0;
}