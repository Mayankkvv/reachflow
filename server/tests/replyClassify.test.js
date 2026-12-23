import { describe, expect, it } from '@jest/globals';
import { classifyMessage, parseAddress } from '../src/utils/replyClassify.js';

const ME = ['me@gmail.com'];
const msg = (headers, labelIds = ['INBOX']) => ({ id: 'm', labelIds, headers });

describe('parseAddress', () => {
  it('reads the address out of a name and brackets, in lower case', () => {
    expect(parseAddress('Asha Rao <Asha@Example.COM>')).toBe('asha@example.com');
    expect(parseAddress('asha@example.com')).toBe('asha@example.com');
    expect(parseAddress('"Rao, Asha" <asha@example.com>')).toBe('asha@example.com');
  });
  it('gives an empty text for nothing useful', () => {
    expect(parseAddress('')).toBe('');
    expect(parseAddress(undefined)).toBe('');
    expect(parseAddress('no address here')).toBe('');
  });
});

describe('classifyMessage', () => {
  it('counts a message from someone else as a reply', () => {
    expect(classifyMessage(msg({ from: 'Asha <asha@example.com>' }), ME)).toEqual({ kind: 'reply', fromAddress: 'asha@example.com' });
  });

  it('skips our own email, whatever the capitals', () => {
    expect(classifyMessage(msg({ from: 'Me <ME@gmail.com>' }, ['SENT']), ME)).toBeNull();
  });

  it('skips drafts and messages without a sender', () => {
    expect(classifyMessage(msg({ from: 'asha@example.com' }, ['DRAFT']), ME)).toBeNull();
    expect(classifyMessage(msg({}), ME)).toBeNull();
  });

  it('recognises bounces by sender, by X-Failed-Recipients and by a delivery report', () => {
    expect(classifyMessage(msg({ from: 'Mail Delivery Subsystem <mailer-daemon@googlemail.com>' }), ME).kind).toBe('bounce');
    expect(classifyMessage(msg({ from: 'postmaster@example.com' }), ME).kind).toBe('bounce');
    expect(classifyMessage(msg({ from: 'x@example.com', 'x-failed-recipients': 'asha@example.com' }), ME).kind).toBe('bounce');
    expect(
      classifyMessage(msg({ from: 'x@example.com', 'content-type': 'multipart/report; report-type=delivery-status' }), ME).kind
    ).toBe('bounce');
  });

  it('recognises automatic answers but not Auto-Submitted: no', () => {
    expect(classifyMessage(msg({ from: 'a@example.com', 'auto-submitted': 'auto-replied' }), ME).kind).toBe('auto-reply');
    expect(classifyMessage(msg({ from: 'a@example.com', precedence: 'Bulk' }), ME).kind).toBe('auto-reply');
    expect(classifyMessage(msg({ from: 'a@example.com', 'x-autoreply': 'yes' }), ME).kind).toBe('auto-reply');
    expect(classifyMessage(msg({ from: 'a@example.com', 'auto-submitted': 'no' }), ME).kind).toBe('reply');
  });

  it('a bounce wins over an automatic label', () => {
    expect(
      classifyMessage(msg({ from: 'mailer-daemon@example.com', 'auto-submitted': 'auto-replied' }), ME).kind
    ).toBe('bounce');
  });
});
