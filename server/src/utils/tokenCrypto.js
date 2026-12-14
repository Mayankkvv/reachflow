import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

const VERSION = 'v1';

// The "user id" is mixed in as extra authenticated data. A token saved for one
// user therefore cannot be decrypted as another user's, even if rows were swapped
const extra = (userId) => Buffer.from(`reachflow:gmail:${userId}`);

// Encrypts a secret (AES-256-GCM). The result is plain text that is safe to store:
//   v1.<random iv>.<authentication tag>.<encrypted bytes>
export function encryptToken(plain, userId, key = env.tokenEncryptionKey) {
  if (!key) throw new Error('TOKEN_ENCRYPTION_KEY is not set');

  const iv = randomBytes(12); // a new random value every time
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(extra(userId));
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);

  return [VERSION, iv, cipher.getAuthTag(), encrypted].map((part) => (Buffer.isBuffer(part) ? part.toString('base64url') : part)).join('.');
}

// Throws if the text was changed, belongs to another user, or the key is wrong
export function decryptToken(stored, userId, key = env.tokenEncryptionKey) {
  if (!key) throw new Error('TOKEN_ENCRYPTION_KEY is not set');

  const [version, iv, tag, encrypted] = String(stored).split('.');
  if (version !== VERSION || !iv || !tag || !encrypted) throw new Error('Stored token has an unknown format');

  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAAD(extra(userId));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));

  return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString('utf8');
}