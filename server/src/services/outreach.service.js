import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Outreach } from '../models/Outreach.js';
import { AppError } from '../utils/AppError.js';
import { findCampaign } from './campaign.service.js';
import { findSuppressed } from './suppression.service.js';

const notFound = () => new AppError(404, 'Outreach not found');

// What the browser is allowed to see about the person
function toPublicOutreach(outreach, contact, doNotContact) {
  return {
    id: outreach._id.toString(),
    stage: outreach.stage,
    createdAt: outreach.createdAt,
    contact: contact && {
      id: contact._id.toString(),
      fullName: contact.fullName,
      email: contact.email,
      company: contact.company,
      jobTitle: contact.jobTitle,
      relationshipType: contact.relationshipType,
      status: contact.status,
      doNotContact,
    },
  };
}

// Links contacts to a campaign, one Outreach record per contact.
// Contacts that cannot be linked are reported, never silently dropped
export async function linkContacts(userId, campaignId, contactIds) {
  const campaign = await findCampaign(userId, campaignId);
  if (campaign.status === 'completed') {
    throw new AppError(409, 'This campaign is completed. Change its status to add contacts');
  }

  // The same ID twice in one request counts once
  const wanted = [...new Set(contactIds.map((id) => id.toLowerCase()))];

  // Only this user's own contacts are found, whatever IDs were sent
  const contacts = await Contact.find({ user: userId, _id: { $in: wanted } }).select(
    'email status'
  );
  const found = new Map(contacts.map((contact) => [contact._id.toString(), contact]));
  const blocked = await findSuppressed(userId, contacts.map((contact) => contact.email));

  const eligible = [];
  const skipped = [];
  for (const id of wanted) {
    const contact = found.get(id);
    if (!contact) skipped.push({ contactId: id, reason: 'not-found' });
    else if (contact.status !== 'active') skipped.push({ contactId: id, reason: 'archived' });
    else if (blocked.has(contact.email)) skipped.push({ contactId: id, reason: 'do-not-contact' });
    else eligible.push(id);
  }

  let added = 0;
  if (eligible.length > 0) {
    // Dates are set by hand, so an existing record is never touched.
    // An existing pair matches the filter and nothing is inserted
    const now = new Date();
    const result = await Outreach.bulkWrite(
      eligible.map((contactId) => ({
        updateOne: {
          filter: { user: userId, campaign: campaign._id, contact: contactId },
          update: { $setOnInsert: { stage: 'new', createdAt: now, updatedAt: now } },
          upsert: true,
        },
      })),
      { timestamps: false, ordered: false }
    );
    added = result.upsertedCount;
  }

  return { added, alreadyLinked: eligible.length - added, skipped };
}

export async function listOutreach(userId, campaignId, { page, limit }) {
  const campaign = await findCampaign(userId, campaignId);
  const filter = { user: userId, campaign: campaign._id };

  const [records, total] = await Promise.all([
    Outreach.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Outreach.countDocuments(filter),
  ]);

  // Two database questions for the whole page, not two per person
  const contacts = records.length
    ? await Contact.find({ user: userId, _id: { $in: records.map((record) => record.contact) } })
    : [];
  const byId = new Map(contacts.map((contact) => [contact._id.toString(), contact]));
  const blocked = await findSuppressed(userId, contacts.map((contact) => contact.email));

  return {
    outreach: records.map((record) => {
      const contact = byId.get(record.contact.toString());
      return toPublicOutreach(record, contact, contact ? blocked.has(contact.email) : false);
    }),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// Only a record where nothing has happened yet can be removed.
// Later it will hold drafts and sent messages, which must not vanish by accident
export async function unlinkContact(userId, campaignId, outreachId) {
  if (!mongoose.isValidObjectId(outreachId)) throw notFound();
  const campaign = await findCampaign(userId, campaignId);

  const owned = { _id: outreachId, user: userId, campaign: campaign._id };
  const removed = await Outreach.findOneAndDelete({ ...owned, stage: 'new' });
  if (removed) return;

  if (await Outreach.exists(owned)) {
    throw new AppError(409, 'This contact already has activity in the campaign and cannot be removed');
  }
  throw notFound();
}