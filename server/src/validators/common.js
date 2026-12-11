import { z } from 'zod';

// Building blocks shared by several validators

// Optional text: missing becomes an empty string
export const text = (max) =>
  z.string().trim().max(max, `Must be at most ${max} characters`).default('');

export const required = (label, max) =>
  z
    .string(`${label} is required`)
    .trim()
    .min(1, `${label} is required`)
    .max(max, `Must be at most ${max} characters`);

// Only web links. This blocks dangerous values such as "javascript:..."
const isWebUrl = (value) =>
  URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol);

export const link = text(200).refine(
  (value) => value === '' || isWebUrl(value),
  'Enter a full link starting with https://'
);