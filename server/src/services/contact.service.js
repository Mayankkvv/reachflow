import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Draft } from '../models/Draft.js';
import { Message } from '../models/Message.js';
import { Reply } from '../models/Reply.js';
import { Schedule } from '../models/Schedule.js';
import { Outreach } from '../models/Outreach.js';
import { AppError } from '../utils/AppError.js';
import {
  addSuppression,
  findSuppressed,
  isSuppressed,
  removeSuppression,
} from './suppression.service.js';

const notFound = () => new AppError(404, 'Contact not found');

// What the browser is allowed to see
function toPublicContact(contact, doNotContact) {
  return {
    id: contact._id.toString(),
    fullName: contact.fullName,
    email: contact.email,
    company: contact.company,
    jobTitle: contact.jobTitle,
    relationshipType: contact.relationshipType,
    linkedinUrl: contact.linkedinUrl,
    notes: contact.notes,
    status: contact.status,
    doNotContact,
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
  };
}

// Search text must be matched literally, never run as a regular expression
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Always filter by owner too, so one user can never reach another's contact
function ownedBy(userId, contactId) {
  if (!mongoose.isValidObjectId(contactId)) throw notFound();
  return { _id: contactId, user: userId };
}

// Turns MongoDB's duplicate error (11000) into a clear message
async function rejectDuplicates(action) {
  try {
    return await action();
  } catch (error) {
    if (error.code !== 11000) throw error;

    const message = 'You already have a contact with this email';
    throw new AppError(409, message, [{ field: 'email', message }]);
  }
}

// A person on the Do Not Contact list cannot be added again
async function rejectSuppressed(userId, email) {
  if (!(await isSuppressed(userId, email))) return;

  const message = 'This email is on your Do Not Contact list';
  throw new AppError(409, message, [{ field: 'email', message }]);
}

// One database question for the whole page, not one per contact
async function withFlags(userId, contacts) {
  const blocked = await findSuppressed(userId, contacts.map((contact) => contact.email));
  return contacts.map((contact) => toPublicContact(contact, blocked.has(contact.email)));
}

async function findContact(userId, contactId) {
  const contact = await Contact.findOne(ownedBy(userId, contactId));
  if (!contact) throw notFound();
  return contact;
}

export async function listContacts(userId, { search, relationshipType, status, page, limit }) {
  const filter = { user: userId };
  if (relationshipType) filter.relationshipType = relationshipType;
  if (status) filter.status = status;

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i'); // i = ignore case
    filter.$or = [{ fullName: pattern }, { email: pattern }, { company: pattern }];
  }

  const [contacts, total] = await Promise.all([
    Contact.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Contact.countDocuments(filter),
  ]);

  return {
    contacts: await withFlags(userId, contacts),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function createContact(userId, data) {
  await rejectSuppressed(userId, data.email);

  // user is set last, so the request body can never choose the owner
  const contact = await rejectDuplicates(() => Contact.create({ ...data, user: userId }));
  return toPublicContact(contact, false);
}

export async function getContact(userId, contactId) {
  const [contact] = await withFlags(userId, [await findContact(userId, contactId)]);
  return contact;
}

export async function updateContact(userId, contactId, data) {
  const contact = await findContact(userId, contactId);
  if (data.email !== contact.email) await rejectSuppressed(userId, data.email);

  contact.set(data);
  await rejectDuplicates(() => contact.save()); // runs Mongoose validation
  return (await withFlags(userId, [contact]))[0];
}

// The Do Not Contact entry is deliberately kept: deleting a contact must not
// make it possible to import or add the same person again
// The contact's outreach records, drafts, schedules and sent-message records go with it
export async function removeContact(userId, contactId) {
  const contact = await Contact.findOneAndDelete(ownedBy(userId, contactId));
  if (!contact) throw notFound();

  await Outreach.deleteMany({ user: userId, contact: contact._id });
  await Draft.deleteMany({ user: userId, contact: contact._id });
  await Message.deleteMany({ user: userId, contact: contact._id });
  await Schedule.deleteMany({ user: userId, contact: contact._id });
  await Reply.deleteMany({ user: userId, contact: contact._id });
}

export async function markDoNotContact(userId, contactId, reason) {
  const contact = await findContact(userId, contactId);
  await addSuppression(userId, contact.email, reason);
  return toPublicContact(contact, true);
}

export async function allowContactAgain(userId, contactId) {
  const contact = await findContact(userId, contactId);
  await removeSuppression(userId, contact.email);
  return toPublicContact(contact, false);
}
