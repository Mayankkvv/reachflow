import { z } from 'zod';

const email = z
  .string('Email is required')
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254, 'Email is too long'));

// strictObject rejects unknown fields, e.g. someone sending "role": "admin"
export const registerSchema = z.strictObject({
  name: z
    .string('Name is required')
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name is too long'),
  email,
  // Long passphrases beat symbol rules. No trimming: spaces are allowed
  password: z
    .string('Password is required')
    .min(15, 'Password must be at least 15 characters')
    .max(128, 'Password is too long'),
});

// Login doesn't repeat the password rules: it only checks the password
export const loginSchema = z.strictObject({
  email,
  password: z
    .string('Password is required')
    .min(1, 'Password is required')
    .max(128, 'Password is too long'),
});