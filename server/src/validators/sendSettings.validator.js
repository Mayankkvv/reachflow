import { z } from 'zod';
import { MAX_DAILY_LIMIT, MAX_GAP_MINUTES, isValidTimeZone, minutesOf } from '../utils/sendWindow.js';

const time = (label) =>
  z.string(`${label} is required`).refine((value) => minutesOf(value) !== null, `${label} must look like 09:30`);

// PUT body: the whole settings object, nothing else
export const sendSettingsSchema = z
  .strictObject({
    timeZone: z.string('Time zone is required').refine(isValidTimeZone, 'That is not a known time zone, for example Asia/Kolkata'),
    days: z
      .array(z.number().int().min(0).max(6), 'Choose at least one day')
      .min(1, 'Choose at least one day')
      .max(7)
      .refine((days) => new Set(days).size === days.length, 'Each day can be chosen once'),
    startTime: time('Start time'),
    endTime: time('End time'),
    dailyLimit: z
      .number('Daily limit must be a number')
      .int('Daily limit must be a whole number')
      .min(1, 'Daily limit must be at least 1')
      .max(MAX_DAILY_LIMIT, `Daily limit can be at most ${MAX_DAILY_LIMIT}`),
    minGapMinutes: z
      .number('Minutes between emails must be a number')
      .int('Minutes between emails must be a whole number')
      .min(0, 'Minutes between emails cannot be negative')
      .max(MAX_GAP_MINUTES, `Minutes between emails can be at most ${MAX_GAP_MINUTES}`),
  })
  .refine((value) => minutesOf(value.startTime) < minutesOf(value.endTime), {
    message: 'The end time must be after the start time (hours that run past midnight are not supported)',
    path: ['endTime'],
  });
