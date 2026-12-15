import { z } from 'zod';

// Sending needs its own, deliberate "yes" in the request, on top of the approval.
// Anything else (missing, false, extra fields) is refused
export const sendSchema = z.strictObject({
  confirm: z.literal(true, 'Sending needs confirm: true'),
});