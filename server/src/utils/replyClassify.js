// Decides what one message in a thread is, using only labels and headers (never the text).
//   reply      : a person wrote back
//   auto-reply : an automatic answer (out of office...). It is NOT a real reply
//   bounce     : the email could not be delivered
// Anything we sent ourselves is skipped (returns null)

// "Asha Rao <Asha@Example.com>" -> "asha@example.com"
export function parseAddress(value) {
  const text = String(value ?? '');
  const match = text.match(/<([^<>\s]+)>/) ?? text.match(/([^\s<>"',;]+@[^\s<>"',;]+)/);
  return match ? match[1].toLowerCase() : '';
}

const BOUNCE_SENDERS = /^(mailer-daemon|postmaster)@/;

export function classifyMessage(message, selfAddresses) {
  const headers = message.headers ?? {};
  const labels = message.labelIds ?? [];
  const from = parseAddress(headers.from);
  const mine = selfAddresses.map((address) => String(address ?? '').toLowerCase()).filter(Boolean);

  // Our own emails and any draft we or the user left in the thread
  if (labels.includes('DRAFT')) return null;
  if (from && mine.includes(from)) return null;
  // No sender at all: we cannot say what it is, so we do not count it
  if (!from) return null;

  const contentType = String(headers['content-type'] ?? '').toLowerCase();
  if (BOUNCE_SENDERS.test(from) || headers['x-failed-recipients'] || contentType.includes('delivery-status')) {
    return { kind: 'bounce', fromAddress: from };
  }

  const autoSubmitted = String(headers['auto-submitted'] ?? '').trim().toLowerCase();
  const precedence = String(headers.precedence ?? '').trim().toLowerCase();
  if (
    (autoSubmitted && autoSubmitted !== 'no') ||
    ['auto_reply', 'bulk', 'junk'].includes(precedence) ||
    headers['x-autoreply'] !== undefined ||
    headers['x-auto-response-suppress'] !== undefined
  ) {
    return { kind: 'auto-reply', fromAddress: from };
  }

  return { kind: 'reply', fromAddress: from };
}
