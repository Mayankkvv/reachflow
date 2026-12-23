import { GmailAccount } from '../models/GmailAccount.js';
import { AppError } from '../utils/AppError.js';
import { decryptToken, encryptToken } from '../utils/tokenCrypto.js';
import { READ_SCOPE, SEND_SCOPE, isGoogleConfigured, refreshAccessToken, revokeToken } from './google.service.js';

// What the browser may see. Never the token, encrypted or not
function toPublicAccount(account) {
  return {
    email: account.email,
    status: account.status,
    canSend: account.scopes.includes(SEND_SCOPE),
    // Added in Step 33. Connections made before it show false until Gmail is connected again
    canRead: account.scopes.includes(READ_SCOPE),
    connectedAt: account.connectedAt,
    lastCheckedAt: account.lastCheckedAt ?? null,
  };
}

export async function getGmailStatus(userId) {
  const account = await GmailAccount.findOne({ user: userId });
  return {
    configured: isGoogleConfigured(),
    account: account ? toPublicAccount(account) : null,
  };
}

// Saves (or replaces) the connection. The refresh token is encrypted first
export async function saveConnection(userId, { identity, refreshToken, scopes }) {
  const account = await GmailAccount.findOneAndUpdate(
    { user: userId },
    {
      $set: {
        googleSub: identity.sub,
        email: identity.email,
        encryptedRefreshToken: encryptToken(refreshToken, userId),
        scopes,
        status: 'connected',
        connectedAt: new Date(),
      },
      $unset: { lastCheckedAt: '' },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return toPublicAccount(account);
}

// Gets a short-lived access token for this user's Gmail.
// Used by the connection check now, and by sending in the next steps
export async function getAccessToken(userId) {
  const account = await GmailAccount.findOne({ user: userId }).select('+encryptedRefreshToken');
  if (!account) throw new AppError(409, 'Gmail is not connected');
  if (account.status !== 'connected') throw new AppError(409, 'Gmail access ended. Connect Gmail again');

  let refreshToken;
  try {
    refreshToken = decryptToken(account.encryptedRefreshToken, userId);
  } catch {
    // The key changed or the row was damaged. Never show details
    console.error('[gmail] could not decrypt a stored token');
    await GmailAccount.updateOne({ user: userId }, { $set: { status: 'needs-reconnect' } });
    throw new AppError(409, 'Gmail access could not be read. Connect Gmail again');
  }

  try {
    const { accessToken } = await refreshAccessToken(refreshToken);
    return { accessToken, account };
  } catch (error) {
    if (error.reason === 'revoked') {
      await GmailAccount.updateOne({ user: userId }, { $set: { status: 'needs-reconnect' } });
    }
    throw error;
  }
}

// Proves the saved connection still works, without sending anything
export async function checkConnection(userId) {
  const { account } = await getAccessToken(userId);
  await GmailAccount.updateOne({ user: userId }, { $set: { lastCheckedAt: new Date() } });
  return { email: account.email };
}

// Cancels the permission at Google (best effort) and forgets the token
export async function disconnectGmail(userId) {
  const account = await GmailAccount.findOne({ user: userId }).select('+encryptedRefreshToken');
  if (!account) throw new AppError(404, 'Gmail is not connected');

  let revoked = false;
  try {
    revoked = await revokeToken(decryptToken(account.encryptedRefreshToken, userId));
  } catch {
    // An unreadable token cannot be revoked. We still delete our copy below
  }

  await GmailAccount.deleteOne({ user: userId });
  return { revoked };
}
