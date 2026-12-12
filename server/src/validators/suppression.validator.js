import { z } from 'zod';
import { SUPPRESSION_REASONS } from '../models/Suppression.js';
import { loginSchema } from './auth.validator.js';

// The same email rule as everywhere else: trimmed, lowercased, valid
const { email } = loginSchema.shape;

// Body of "mark as Do Not Contact". Sending nothing means "manual"
export const markSchema = z.strictObject({
  reason: z.enum(SUPPRESSION_REASONS, 'Choose a valid reason').default('manual'),
});

export const emailSchema = z.strictObject({ email });