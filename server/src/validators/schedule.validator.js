import { z } from 'zod';

// Scheduling needs its own, deliberate "yes" on top of the approval, and an exact time.
// The time must be a full date and time with a zone, such as 2026-12-20T09:30:00+05:30 or ...Z
export const scheduleSchema = z.strictObject({
  sendAt: z.iso.datetime({ offset: true, error: 'sendAt must be a date and time such as 2026-12-20T09:30:00+05:30' }),
  confirm: z.literal(true, 'Scheduling needs confirm: true'),
});
