import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Draft } from '../models/Draft.js';
import { Outreach } from '../models/Outreach.js';
import { AppError } from '../utils/AppError.js';
import { approvalHash } from '../utils/approvalHash.js';
import { checkDraftText, hasPlaceholder } from '../validators/aiDraft.validator.js';
import { findCampaign } from './campaign.service.js';
import { findOutreach, toPublicDraft } from './draft.service.js';
import { buildFacts } from './draftPrompt.js';
import { getProfile } from './profile.service.js';
import { isSuppressed } from './suppression.service.js';

const conflict = (message, errors) => new AppError(409, message, errors);
const draftNotFound = () => new AppError(404, 'Draft not found');
const changedMeanwhile = () => conflict('The draft changed while you were working. Refresh and try again');

// Loads everything a change needs and checks the rules every change shares.
// Only the newest version of a draft can be changed
async function loadForChange(userId, campaignId, outreachId, draftId) {
  const campaign = await findCampaign(userId, campaignId);
  if (campaign.status !== 'active') {
    throw conflict('Drafts can only be changed in an active campaign');
  }
  const outreach = await findOutreach(userId, campaign, outreachId);

  if (!mongoose.isValidObjectId(draftId)) throw draftNotFound();
  const draft = await Draft.findOne({ _id: draftId, user: userId, outreach: outreach._id });
  if (!draft) throw draftNotFound();

  const newest = await Draft.findOne({ user: userId, outreach: outreach._id })
    .sort({ version: -1 })
    .select('version');
  if (newest.version !== draft.version) {
    throw conflict('Only the newest version of a draft can be changed');
  }

  const contact = await Contact.findOne({ _id: outreach.contact, user: userId });
  if (!contact) throw new AppError(404, 'Contact not found');

  const profile = await getProfile(userId);
  if (!profile?.fullName) throw conflict('Fill in and save your profile first');

  const facts = buildFacts({ profile, contact, campaign, hasResume: Boolean(campaign.resume) });
  return { campaign, outreach, draft, contact, facts };
}

// The user's own wording becomes a NEW version. The old version is never changed.
// Editing an approved draft cancels the approval, because the new version is not approved
export async function editDraft(userId, campaignId, outreachId, draftId, { subject, body }) {
  const { outreach, draft, contact, campaign, facts } = await loadForChange(
    userId,
    campaignId,
    outreachId,
    draftId
  );

  if (!['drafted', 'approved'].includes(outreach.stage)) {
    throw conflict('This person is past the drafting stage, so the draft cannot be edited');
  }
  if (subject === draft.subject && body === draft.body) {
    throw conflict('Nothing was changed');
  }

  let created;
  try {
    created = await Draft.create({
      user: userId,
      outreach: outreach._id,
      campaign: campaign._id,
      contact: contact._id,
      version: draft.version + 1,
      status: 'drafted',
      source: 'user',
      basedOnVersion: draft.version,
      subject,
      body,
      // The AI did not write this version, so only our own checks apply
      warnings: checkDraftText(subject, body, facts),
      statusHistory: [{ status: 'drafted', at: new Date() }],
    });
  } catch (error) {
    if (error.code === 11000) throw changedMeanwhile();
    throw error;
  }

  // The person goes back to "drafted" until the new version is approved
  if (outreach.stage === 'approved') {
    await Outreach.updateOne(
      { _id: outreach._id, user: userId, stage: 'approved' },
      { $set: { stage: 'drafted' } }
    );
  }

  return toPublicDraft(created);
}

// Moves the newest version to "under-review" or "approved".
//   drafted      -> under-review  (the user starts reading)
//   under-review -> approved      (the user accepts; the only way to approve)
//   approved     -> under-review  (the user withdraws the approval)
// Each move is one atomic update that only works from the expected status
export async function changeDraftStatus(
  userId,
  campaignId,
  outreachId,
  draftId,
  { status, acknowledgeWarnings }
) {
  const context = await loadForChange(userId, campaignId, outreachId, draftId);

  return status === 'approved'
    ? approve(userId, context, acknowledgeWarnings)
    : startReview(userId, context);
}

async function startReview(userId, { outreach, draft }) {
  if (draft.status === 'under-review') throw conflict('This draft is already under review');
  if (!['drafted', 'approved'].includes(draft.status)) {
    throw conflict('This draft can no longer be changed');
  }
  const withdrawing = draft.status === 'approved';

  const updated = await Draft.findOneAndUpdate(
    { _id: draft._id, user: userId, status: draft.status },
    {
      $set: { status: 'under-review' },
      $push: { statusHistory: { status: 'under-review', at: new Date() } },
      // Withdrawing an approval also removes the fingerprint
      ...(withdrawing && { $unset: { approval: '' } }),
    },
    { new: true }
  );
  if (!updated) throw changedMeanwhile();

  if (withdrawing) {
    await Outreach.updateOne(
      { _id: outreach._id, user: userId, stage: 'approved' },
      { $set: { stage: 'drafted' } }
    );
  }
  return toPublicDraft(updated);
}

async function approve(userId, { campaign, outreach, draft, contact, facts }, acknowledgeWarnings) {
  if (draft.status !== 'under-review') {
    throw conflict('Put the draft under review and read it before approving');
  }
  if (outreach.stage !== 'drafted') {
    throw conflict('This person is not at the drafting stage, so the draft cannot be approved');
  }
  if (contact.status !== 'active') {
    throw conflict('This contact is archived. Make it active again to approve a draft');
  }
  if (await isSuppressed(userId, contact.email)) {
    throw conflict('This person is on your Do Not Contact list');
  }

  // Text that still has [Name]-style gaps can never be approved
  if (hasPlaceholder(`${draft.subject}\n${draft.body}`)) {
    throw conflict('Replace the placeholder text, such as [Name], before approving');
  }

  // The checks run again on the saved text, so they are never out of date
  const issues = new Set(checkDraftText(draft.subject, draft.body, facts));
  if (draft.source === 'ai') {
    for (const warning of draft.ai?.warnings ?? []) issues.add(warning);
    for (const claim of draft.ai?.unsupportedClaims ?? []) issues.add(`Unsupported claim: ${claim}`);
  }
  if (issues.size > 0 && !acknowledgeWarnings) {
    throw conflict(
      'This draft has warnings. Read them, then approve again with acknowledgeWarnings set to true',
      [...issues].map((message) => ({ field: 'warnings', message }))
    );
  }

  const now = new Date();
  const updated = await Draft.findOneAndUpdate(
    { _id: draft._id, user: userId, status: 'under-review' },
    {
      $set: {
        status: 'approved',
        approval: {
          hash: approvalHash({
            email: contact.email,
            subject: draft.subject,
            body: draft.body,
            resumeId: campaign.resume,
          }),
          approvedAt: now,
          acknowledgedWarnings: issues.size > 0,
        },
      },
      $push: { statusHistory: { status: 'approved', at: now } },
    },
    { new: true }
  );
  if (!updated) throw changedMeanwhile();

  await Outreach.updateOne(
    { _id: outreach._id, user: userId, stage: 'drafted' },
    { $set: { stage: 'approved' } }
  );

  return toPublicDraft(updated, { approvalCurrent: true });
}