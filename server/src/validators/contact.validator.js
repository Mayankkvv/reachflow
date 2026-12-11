import { z } from 'zod';
import { CONTACT_STATUSES, RELATIONSHIP_TYPES } from '../models/Contact.js';
import { loginSchema } from './auth.validator.js';
import { link, required, text } from './common.js';

// The same email rule as login: trimmed, lowercased, valid
const { email } = loginSchema.shape;

const relationshipType = z.enum(RELATIONSHIP_TYPES, 'Choose a valid relationship type');
const status = z.enum(CONTACT_STATUSES, 'Choose a valid status');

// Used for creating and for updating a contact
export const contactSchema = z.strictObject({
  fullName: required('Full name', 80),
  email,
  company: text(120),
  jobTitle: text(120),
  relationshipType: relationshipType.default('other'),
  linkedinUrl: link,
  notes: text(2000),
  status: status.default('active'),
});

// Query string values always arrive as text, so numbers are converted
export const contactQuerySchema = z.strictObject({
  search: text(100),
  relationshipType: relationshipType.optional(),
  status: status.optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// "dryRun" defaults to true: nothing is saved unless the caller asks for it
export const importQuerySchema = z.strictObject({
  dryRun: z
    .enum(['true', 'false'], 'dryRun must be true or false')
    .default('true')
    .transform((value) => value === 'true'),
});