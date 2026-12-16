import { z } from 'zod';

// The user's own answer after looking in their Gmail Sent folder.
// "confirm: true" makes sure this cannot happen by a stray request
export const resolveSchema = z.strictObject({
  outcome: z.enum(['sent', 'not-sent'], 'outcome must be "sent" or "not-sent"'),
  confirm: z.literal(true, 'This needs confirm: true'),
});
