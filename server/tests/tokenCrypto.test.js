import { describe, expect, it } from '@jest/globals';
import { randomBytes } from 'node:crypto';
import { decryptToken, encryptToken } from '../src/utils/tokenCrypto.js';

const key = randomBytes(32);
const USER = '507f1f77bcf86cd799439011';

describe('token encryption', () => {
  it('gives back the same text after decrypting', () => {
    const stored = encryptToken('1//refresh-token-value', USER, key);
    expect(decryptToken(stored, USER, key)).toBe('1//refresh-token-value');
  });

  it('never stores the token as readable text', () => {
    const stored = encryptToken('1//refresh-token-value', USER, key);
    expect(stored).not.toContain('refresh-token-value');
    expect(stored.startsWith('v1.')).toBe(true);
  });

  it('uses a new random value each time, so equal tokens look different', () => {
    expect(encryptToken('same', USER, key)).not.toBe(encryptToken('same', USER, key));
  });

  it('refuses to decrypt for another user', () => {
    const stored = encryptToken('secret', USER, key);
    expect(() => decryptToken(stored, '507f1f77bcf86cd799439099', key)).toThrow();
  });

  it('refuses text that was changed', () => {
    const [version, iv, tag, encrypted] = encryptToken('secret', USER, key).split('.');
    const flipped = Buffer.from(encrypted, 'base64url');
    flipped[0] ^= 1;
    expect(() => decryptToken([version, iv, tag, flipped.toString('base64url')].join('.'), USER, key)).toThrow();
  });

  it('refuses the wrong key', () => {
    const stored = encryptToken('secret', USER, key);
    expect(() => decryptToken(stored, USER, randomBytes(32))).toThrow();
  });

  it('refuses text in an unknown format', () => {
    expect(() => decryptToken('not-a-token', USER, key)).toThrow('unknown format');
  });
});