import { z } from 'zod';
import { CAMPAIGN_STATUSES } from '../models/Campaign.js';
import { link, required, text } from './common.js';

const status = z.enum(CAMPAIGN_STATUSES, 'Choose a valid status');

// A resume ID is 24 hex characters. Empty means "no resume"
const resumeId = z
  .union([z.literal(''), z.string().regex(/^[a-f\d]{24}$/i, 'Choose one of your resumes')])
  .default('');

// Used for creating and for updating a campaign
export const campaignSchema = z.strictObject({
  name: required('Campaign name', 100),
  company: required('Company', 120),
  roleTitle: required('Role', 120),
  jobId: text(60),
  jobUrl: link,
  location: text(120),
  jobDescription: text(10000),
  notes: text(2000),
  resumeId,
  status: status.default('active'),
});

// Query string values always arrive as text, so numbers are converted
export const campaignQuerySchema = z.strictObject({
  status: status.optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});