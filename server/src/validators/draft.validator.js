import { z } from 'zod';
import { required } from './common.js';

// The user's own wording for a new version of a draft
export const editDraftSchema = z.strictObject({
  subject: required('Subject', 150),
  body: required('Email text', 3000),
});

// "under-review": the user is reading it (also how an approval is withdrawn).
// "approved": the user accepts it. If the draft has warnings, the user must
// say they have read them
export const draftStatusSchema = z.strictObject({
  status: z.enum(['under-review', 'approved'], 'Status must be under-review or approved'),
  acknowledgeWarnings: z.boolean('acknowledgeWarnings must be true or false').default(false),
});