import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { AppError } from '../utils/AppError.js';

const notFound = () => new AppError(404, 'Contact not found');

// What the browser is allowed to see
function toPublicContact(contact) {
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
    contacts: contacts.map(toPublicContact),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function createContact(userId, data) {
  // user is set last, so the request body can never choose the owner
  const contact = await rejectDuplicates(() => Contact.create({ ...data, user: userId }));
  return toPublicContact(contact);
}

export async function getContact(userId, contactId) {
  return toPublicContact(await findContact(userId, contactId));
}

export async function updateContact(userId, contactId, data) {
  const contact = await findContact(userId, contactId);
  contact.set(data);
  await rejectDuplicates(() => contact.save()); // runs Mongoose validation
  return toPublicContact(contact);
}

// Later phases must also delete this contact's outreach data here
export async function removeContact(userId, contactId) {
  const contact = await Contact.findOneAndDelete(ownedBy(userId, contactId));
  if (!contact) throw notFound();
}