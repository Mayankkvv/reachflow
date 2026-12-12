import { parse } from 'csv-parse/sync';
import { Contact } from '../models/Contact.js';
import { AppError } from '../utils/AppError.js';
import { contactSchema } from '../validators/contact.validator.js';
import { findSuppressed } from './suppression.service.js';

export const MAX_ROWS = 500;
const PREVIEW_ROWS = 10;

// Accepted headings, compared in lowercase without spaces, "_" or "-"
const COLUMNS = new Map([
  ['fullname', 'fullName'],
  ['name', 'fullName'],
  ['email', 'email'],
  ['emailaddress', 'email'],
  ['company', 'company'],
  ['jobtitle', 'jobTitle'],
  ['position', 'jobTitle'],
  ['relationship', 'relationshipType'],
  ['relationshiptype', 'relationshipType'],
  ['linkedin', 'linkedinUrl'],
  ['linkedinurl', 'linkedinUrl'],
  ['notes', 'notes'],
]);

// Turns the file into rows of cells
function readCsv(buffer) {
  let content;
  try {
    // "fatal" refuses other encodings instead of silently damaging names
    content = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new AppError(400, 'Save the file as "CSV UTF-8" and try again');
  }

  try {
    return parse(content, { relax_column_count: true });
  } catch (error) {
    throw new AppError(400, `The file is not a valid CSV (check line ${error.lines})`);
  }
}

// Works out which contact field each column holds
function readHeader(header = []) {
  const fields = header.map((title) =>
    COLUMNS.get(title.toLowerCase().replace(/[\s_-]/g, ''))
  );
  const known = fields.filter(Boolean);

  if (!known.includes('fullName') || !known.includes('email')) {
    throw new AppError(400, 'The first row must have "name" and "email" columns');
  }
  if (new Set(known).size !== known.length) {
    throw new AppError(400, 'Two columns hold the same information. Remove one');
  }

  const ignoredColumns = header.filter((title, i) => !fields[i] && title.trim());
  return { fields, ignoredColumns };
}

// Returns { data } for a good row, or { errors } for a bad one
function checkRow(cells, fields) {
  if (cells.slice(fields.length).some((cell) => cell.trim())) {
    return { errors: ['Too many columns. Put quotes around text that contains commas'] };
  }

  const record = {};
  fields.forEach((field, i) => {
    const value = cells[i]?.trim();
    if (field && value) record[field] = value;
  });

  // "College Senior" and "college_senior" both mean "college-senior"
  if (record.relationshipType) {
    record.relationshipType = record.relationshipType.toLowerCase().replace(/[\s_]+/g, '-');
  }

  // Exactly the same rules as adding a contact by hand
  const result = contactSchema.safeParse(record);
  if (result.success) return { data: result.data };

  return { errors: result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) };
}

// With dryRun true, nothing is saved: the caller only gets the report
export async function importContacts(userId, file, { dryRun }) {
  if (!file) throw new AppError(400, 'Choose a CSV file to import');

  const [header, ...rows] = readCsv(file.buffer);
  const { fields, ignoredColumns } = readHeader(header);

  const filled = rows
    // Row 1 is the header, so these numbers match what a spreadsheet shows
    .map((cells, index) => ({ cells, row: index + 2 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim()));

  if (filled.length === 0) throw new AppError(400, 'The file has no contacts in it');
  if (filled.length > MAX_ROWS) {
    throw new AppError(400, `Import at most ${MAX_ROWS} contacts at a time`);
  }

  const valid = [];
  const invalid = [];
  const duplicates = [];
  const blocked = [];
  const seen = new Set();

  for (const { cells, row } of filled) {
    const { data, errors } = checkRow(cells, fields);

    if (errors) {
      invalid.push({ row, errors });
    } else if (seen.has(data.email)) {
      duplicates.push({ row, email: data.email, reason: 'Repeated in this file' });
    } else {
      seen.add(data.email);
      valid.push({ row, data });
    }
  }

  // People on the Do Not Contact list are never imported
  const onList = await findSuppressed(userId, [...seen]);

  // Which of these emails does this user already have?
  const existing = await Contact.find({ user: userId, email: { $in: [...seen] } }).select('email');
  const taken = new Set(existing.map((contact) => contact.email));

  const ready = [];
  for (const item of valid) {
    if (onList.has(item.data.email)) {
      blocked.push({ row: item.row, email: item.data.email });
    } else if (taken.has(item.data.email)) {
      duplicates.push({ row: item.row, email: item.data.email, reason: 'Already in your contacts' });
    } else {
      ready.push(item);
    }
  }
  duplicates.sort((a, b) => a.row - b.row);

  let importedCount = 0;
  if (!dryRun && ready.length > 0) {
    // "upsert" with $setOnInsert adds new contacts and never changes old ones,
    // even if the same import is sent twice at once
    const now = new Date();
    const result = await Contact.bulkWrite(
      ready.map(({ data }) => ({
        updateOne: {
          filter: { user: userId, email: data.email },
          // The dates are set by hand: Mongoose's automatic ones would
          // also touch a contact that already exists
          update: { $setOnInsert: { ...data, createdAt: now, updatedAt: now } },
          upsert: true,
          timestamps: false,
        },
      })),
      { ordered: false }
    );
    importedCount = result.upsertedCount;
  }

  return {
    dryRun,
    totalRows: filled.length,
    readyCount: ready.length,
    importedCount,
    preview: ready.slice(0, PREVIEW_ROWS).map(({ row, data }) => ({
      row,
      fullName: data.fullName,
      email: data.email,
      company: data.company,
      relationshipType: data.relationshipType,
    })),
    duplicates,
    blocked,
    invalid,
    ignoredColumns,
  };
}