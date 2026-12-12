import { z } from 'zod';

export const MAX_LINK_AT_ONCE = 100;

// A contact ID is 24 hex characters
const contactId = z.string('Each contact ID must be text').regex(/^[a-f\d]{24}$/i, 'Invalid contact ID');

export const linkSchema = z.strictObject({
  contactIds: z
    .array(contactId, 'contactIds must be a list')
    .min(1, 'Choose at least one contact')
    .max(MAX_LINK_AT_ONCE, `Choose at most ${MAX_LINK_AT_ONCE} contacts at a time`),
});

// Query string values always arrive as text, so numbers are converted
export const outreachQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});