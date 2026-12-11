import { z } from 'zod';

// Optional text: missing becomes an empty string
const text = (max) =>
  z.string().trim().max(max, `Must be at most ${max} characters`).default('');

const required = (label, max) =>
  z
    .string(`${label} is required`)
    .trim()
    .min(1, `${label} is required`)
    .max(max, `Must be at most ${max} characters`);

// Only web links. This blocks dangerous values such as "javascript:..."
const isWebUrl = (value) =>
  URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol);

const link = text(200).refine(
  (value) => value === '' || isWebUrl(value),
  'Enter a full link starting with https://'
);

const month = text(7).refine(
  (value) => value === '' || /^\d{4}-(0[1-9]|1[0-2])$/.test(value),
  'Use the format YYYY-MM'
);

const project = z.strictObject({
  name: required('Project name', 80),
  description: text(1000),
  achievements: z.array(required('Achievement', 200)).max(6, 'At most 6 achievements').default([]),
  url: link,
});

const experience = z
  .strictObject({
    title: required('Job title', 80),
    organization: required('Organization', 80),
    type: z.enum(['internship', 'full-time', 'part-time', 'freelance', 'other']).default('internship'),
    startDate: month,
    endDate: month,
    description: text(1000),
  })
  // "YYYY-MM" strings sort in date order, so they can be compared directly
  .refine((item) => !item.startDate || !item.endDate || item.endDate >= item.startDate, {
    message: 'End date is before start date',
    path: ['endDate'],
  });

// Remove repeats such as "React" and "react"
const uniqueIgnoringCase = (list) =>
  list.filter(
    (item, index) =>
      list.findIndex((other) => other.toLowerCase() === item.toLowerCase()) === index
  );

export const profileSchema = z.strictObject({
  fullName: required('Full name', 80),
  college: text(120),
  degree: text(120),
  graduationYear: z
    .number('Graduation year must be a number')
    .int()
    .min(1950)
    .max(2100)
    .nullable()
    .default(null),
  introduction: text(1000),
  skills: z
    .array(required('Skill', 40))
    .max(50, 'At most 50 skills')
    .default([])
    .transform(uniqueIgnoringCase),
  projects: z.array(project).max(10, 'At most 10 projects').default([]),
  experience: z.array(experience).max(10, 'At most 10 entries').default([]),
  links: z
    .strictObject({ github: link, linkedin: link, portfolio: link })
    .prefault({}),
});