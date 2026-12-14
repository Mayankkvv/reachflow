import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Contact } from '../models/Contact.js';
import { Draft } from '../models/Draft.js';
import { Outreach } from '../models/Outreach.js';
import { AppError } from '../utils/AppError.js';
import { approvalHash } from '../utils/approvalHash.js';
import { AI_DRAFT_JSON_SCHEMA, checkAiDraft } from '../validators/aiDraft.validator.js';
import { findCampaign } from './campaign.service.js';
import { PROMPT_VERSION, SYSTEM_PROMPT, buildFacts, buildUserMessage } from './draftPrompt.js';
import { createJsonCompletion } from './groq.service.js';
import { getProfile } from './profile.service.js';
import { isSuppressed } from './suppression.service.js';

const outreachNotFound = () => new AppError(404, 'Outreach not found');

// What the browser is allowed to see about a draft.
// approvalCurrent: the approval still matches the current recipient, text and resume
export function toPublicDraft(draft, { approvalCurrent = false } = {}) {
  return {
    id: draft._id.toString(),
    outreachId: draft.outreach.toString(),
    version: draft.version,
    status: draft.status,
    source: draft.source,
    basedOnVersion: draft.basedOnVersion ?? null,
    subject: draft.subject,
    body: draft.body,
    // Older drafts kept their warnings inside "ai"
    warnings: [...(draft.warnings ?? draft.ai?.warnings ?? [])],
    createdAt: draft.createdAt,
    // The approval fingerprint (hash) stays on the server
    approval: draft.approval?.hash
      ? {
          approvedAt: draft.approval.approvedAt,
          acknowledgedWarnings: draft.approval.acknowledgedWarnings,
          current: approvalCurrent,
        }
      : null,
    history: (draft.statusHistory ?? []).map(({ status, at }) => ({ status, at })),
    ai: draft.ai && {
      model: draft.ai.model,
      personalizationReason: draft.ai.personalizationReason,
      factsUsed: draft.ai.factsUsed.map(({ id, text }) => ({ id, text })),
      missingInfo: [...draft.ai.missingInfo],
      unsupportedClaims: [...draft.ai.unsupportedClaims],
      warnings: [...draft.ai.warnings],
    },
  };
}

// The outreach must belong to this user AND to this campaign
export async function findOutreach(userId, campaign, outreachId) {
  if (!mongoose.isValidObjectId(outreachId)) throw outreachNotFound();

  const outreach = await Outreach.findOne({ _id: outreachId, user: userId, campaign: campaign._id });
  if (!outreach) throw outreachNotFound();
  return outreach;
}

// Writes a new draft version for one person in one campaign.
// Nothing is sent and nothing is approved: the user must review it first
export async function generateDraft(userId, campaignId, outreachId) {
  const campaign = await findCampaign(userId, campaignId);
  if (campaign.status !== 'active') {
    throw new AppError(409, 'Drafts can only be written for an active campaign');
  }

  const outreach = await findOutreach(userId, campaign, outreachId);
  // Later stages already have an approved or sent message. Rewriting is a separate feature
  if (!['new', 'drafted'].includes(outreach.stage)) {
    throw new AppError(409, 'This person is past the drafting stage, so a new draft cannot be written');
  }

  const contact = await Contact.findOne({ _id: outreach.contact, user: userId });
  if (!contact) throw new AppError(404, 'Contact not found');
  if (contact.status !== 'active') {
    throw new AppError(409, 'This contact is archived. Make it active again to write a draft');
  }
  if (await isSuppressed(userId, contact.email)) {
    throw new AppError(409, 'This person is on your Do Not Contact list');
  }

  // Without a profile the AI would have nothing true to say about the sender
  const profile = await getProfile(userId);
  if (!profile?.fullName) {
    throw new AppError(409, 'Fill in and save your profile before writing drafts');
  }

  const facts = buildFacts({ profile, contact, campaign, hasResume: Boolean(campaign.resume) });
  const result = await createJsonCompletion({
    system: SYSTEM_PROMPT,
    user: buildUserMessage(facts),
    schemaName: 'outreach_draft',
    schema: AI_DRAFT_JSON_SCHEMA,
    maxCompletionTokens: 3000,
    temperature: 0.5,
  });

  // Throws if the answer is unusable. Smaller problems come back as warnings
  const checked = checkAiDraft(result.data, facts);

  // Next version number. If two requests race, the unique index stops the second
  const last = await Draft.findOne({ user: userId, outreach: outreach._id })
    .sort({ version: -1 })
    .select('version');

  let draft;
  try {
    draft = await Draft.create({
      user: userId,
      outreach: outreach._id,
      campaign: campaign._id,
      contact: contact._id,
      version: (last?.version ?? 0) + 1,
      status: 'drafted',
      source: 'ai',
      subject: checked.subject,
      body: checked.body,
      warnings: checked.warnings,
      statusHistory: [{ status: 'drafted', at: new Date() }],
      ai: {
        model: result.model ?? env.groqModel,
        promptVersion: PROMPT_VERSION,
        personalizationReason: checked.personalizationReason,
        factsUsed: checked.factsUsed,
        missingInfo: checked.missingInfo,
        unsupportedClaims: checked.unsupportedClaims,
        warnings: checked.warnings,
        usage: {
          promptTokens: result.usage?.prompt_tokens,
          completionTokens: result.usage?.completion_tokens,
          totalTokens: result.usage?.total_tokens,
        },
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError(409, 'A draft was just created for this person. Refresh and look again');
    }
    throw error;
  }

  // The first draft moves the person from "new" to "drafted". Later drafts leave the stage alone
  await Outreach.updateOne({ _id: outreach._id, user: userId, stage: 'new' }, { $set: { stage: 'drafted' } });

  return toPublicDraft(draft);
}

// Who the drafts are for, as the browser may see it
function toPublicPerson(outreach, contact, doNotContact) {
  return {
    outreachId: outreach._id.toString(),
    stage: outreach.stage,
    contact: contact
      ? {
          id: contact._id.toString(),
          fullName: contact.fullName,
          company: contact.company,
          jobTitle: contact.jobTitle,
          relationshipType: contact.relationshipType,
          status: contact.status,
          doNotContact,
        }
      : null,
  };
}

// All versions for one person, newest first, and who that person is
export async function listDrafts(userId, campaignId, outreachId) {
  const campaign = await findCampaign(userId, campaignId);
  const outreach = await findOutreach(userId, campaign, outreachId);

  const drafts = await Draft.find({ user: userId, outreach: outreach._id })
    .sort({ version: -1 })
    .limit(50);

  // The contact is needed for the person's details, and to check approvals:
  // an approval is only valid while the recipient's email, the text and the
  // campaign's resume are unchanged, and only for the newest version
  const contact = await Contact.findOne({ _id: outreach.contact, user: userId });
  const doNotContact = contact ? await isSuppressed(userId, contact.email) : false;
  const newest = drafts[0]?.version;

  return {
    person: toPublicPerson(outreach, contact, doNotContact),
    drafts: drafts.map((draft) =>
      toPublicDraft(draft, {
        approvalCurrent:
          Boolean(contact) &&
          draft.version === newest &&
          draft.approval?.hash ===
            approvalHash({
              email: contact.email,
              subject: draft.subject,
              body: draft.body,
              resumeId: campaign.resume,
            }),
      })
    ),
  };
}