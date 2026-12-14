import { z } from 'zod';
import { AppError } from '../utils/AppError.js';

// What we require the AI to answer. Zod checks it after the AI has answered,
// because even a "strict" answer can still be too short, too long or nonsense
export const aiDraftSchema = z.strictObject({
  subject: z.string().trim().min(3).max(150),
  body: z.string().trim().min(80).max(3000),
  personalizationReason: z.string().trim().min(1).max(500),
  // IDs from the fact list, such as "F3"
  factsUsed: z.array(z.string().regex(/^F\d{1,3}$/)).max(60),
  missingInfo: z.array(z.string().trim().min(1).max(200)).max(10),
  unsupportedClaims: z.array(z.string().trim().min(1).max(300)).max(10),
});

// The same shape in the format Groq wants. Strict mode needs every property in
// "required" and additionalProperties: false. Length limits are left to Zod
export const AI_DRAFT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    subject: { type: 'string' },
    body: { type: 'string' },
    personalizationReason: { type: 'string' },
    factsUsed: { type: 'array', items: { type: 'string' } },
    missingInfo: { type: 'array', items: { type: 'string' } },
    unsupportedClaims: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'subject',
    'body',
    'personalizationReason',
    'factsUsed',
    'missingInfo',
    'unsupportedClaims',
  ],
  additionalProperties: false,
};

// Email addresses and links. This is a best-effort check, not a perfect one. It finds:
//  - links that start with http://, https:// or www.
//  - a domain followed by a path, such as "site.example/apply"
//  - common bare domains such as "github.com"
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const LINK =
  /(?:https?:\/\/|www\.)[^\s<>"')]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"')]*|\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|in|app|ai|co|edu|me|xyz)\b/gi;
// Text the AI left for a human to fill in, such as [Name] or {{company}}
const PLACEHOLDER = /\[[^\]\n]{1,40}\]|\{\{[^}\n]*\}\}|<[A-Za-z][^>\n]{0,40}>|\bX{3,}\b|\bTBD\b/;

// "https://www.GitHub.com/me/." and "github.com/me" count as the same link
function normalizeLink(link) {
  return link
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[.,;:!?]+$/, '')
    .replace(/\/+$/, '');
}

export function findLinks(text) {
  return (text.replace(EMAIL, ' ').match(LINK) ?? []).map(normalizeLink);
}

export function findEmails(text) {
  return text.match(EMAIL) ?? [];
}

export function hasPlaceholder(text) {
  return PLACEHOLDER.test(text);
}

const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// Checks any draft text (written by the AI or by the user) against the facts.
// Returns a list of warnings. An empty list means nothing suspicious was found
export function checkDraftText(subject, body, facts) {
  const warnings = [];
  const text = `${subject}\n${body}`;

  if (hasPlaceholder(text)) {
    warnings.push('The draft contains placeholder text that must be replaced before sending');
  }

  // Only links that appear in the sender's own (trusted) facts are allowed.
  // Notes and job descriptions are untrusted, so a link planted there does not count
  const allowed = new Set(facts.filter((fact) => !fact.untrusted).flatMap((fact) => findLinks(fact.text)));
  const strange = [...new Set(findLinks(text))].filter((link) => !allowed.has(link));
  if (strange.length > 0) {
    warnings.push(`The draft contains a link that is not in your profile or campaign: ${clip(strange.join(', '), 150)}`);
  }

  // We never give the AI any email address, so any address in the text is suspicious
  if (findEmails(text).length > 0) {
    warnings.push('The draft contains an email address that was not provided');
  }

  const words = body.split(/\s+/).length;
  if (words > 250) {
    warnings.push(`The email is long (${words} words). Consider shortening it`);
  }

  return warnings;
}

// Turns the raw AI answer into a safe draft, or throws.
//   facts: the list the AI was given. Trusted facts decide which links are allowed
// Problems that make the draft unusable throw a 502. Smaller problems become
// "warnings" that the review screen shows to the user
export function checkAiDraft(raw, facts) {
  const parsed = aiDraftSchema.safeParse(raw);
  if (!parsed.success) {
    // Log only which fields were wrong, never the text itself
    const fields = parsed.error.issues.map((issue) => issue.path.join('.') || 'answer');
    console.error(`[ai-draft] answer rejected, fields: ${[...new Set(fields)].join(', ')}`);
    throw new AppError(502, 'The AI did not write a usable draft. Try again');
  }
  const draft = parsed.data;

  // The AI may only cite facts that exist. An invented ID means we cannot trust its list
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const cited = [...new Set(draft.factsUsed)];
  if (cited.some((id) => !byId.has(id))) {
    console.error('[ai-draft] answer rejected: cited a fact that does not exist');
    throw new AppError(502, 'The AI did not write a usable draft. Try again');
  }

  const warnings = checkDraftText(draft.subject, draft.body, facts);
  if (cited.length === 0) {
    warnings.push('The AI did not name any facts it used, so the personalization cannot be checked');
  }

  return {
    subject: draft.subject,
    body: draft.body,
    personalizationReason: draft.personalizationReason,
    factsUsed: cited.map((id) => ({ id, text: clip(byId.get(id).text, 300) })),
    missingInfo: draft.missingInfo,
    unsupportedClaims: draft.unsupportedClaims,
    warnings,
  };
}