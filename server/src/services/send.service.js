import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Draft } from '../models/Draft.js';
import { Message } from '../models/Message.js';
import { Outreach } from '../models/Outreach.js';
import { Resume } from '../models/Resume.js';
import { AppError } from '../utils/AppError.js';
import { approvalHash } from '../utils/approvalHash.js';
import { hasPlaceholder } from '../validators/aiDraft.validator.js';
import { findCampaign } from './campaign.service.js';
import { findOutreach } from './draft.service.js';
import { getAccessToken, getGmailStatus } from './gmail.service.js';
import { sendMessage } from './google.service.js';
import { buildRawMessage } from './mime.service.js';
import { isSuppressed } from './suppression.service.js';

const conflict = (message, errors) => new AppError(409, message, errors);

// Loads everything a send depends on, then lists every reason it must NOT happen yet.
// The preview shows this list, and the real send refuses if it is not empty,
// so the two can never disagree
async function loadSendContext(userId, campaignId, outreachId, draftId, { withFile = false } = {}) {
  const campaign = await findCampaign(userId, campaignId);
  const outreach = await findOutreach(userId, campaign, outreachId);

  if (!mongoose.isValidObjectId(draftId)) throw new AppError(404, 'Draft not found');
  const draft = await Draft.findOne({ _id: draftId, user: userId, outreach: outreach._id });
  if (!draft) throw new AppError(404, 'Draft not found');

  const newest = await Draft.findOne({ user: userId, outreach: outreach._id })
    .sort({ version: -1 })
    .select('version');
  const contact = await Contact.findOne({ _id: outreach.contact, user: userId });
  const existing = await Message.findOne({ user: userId, outreach: outreach._id, kind: 'initial' });
  const gmail = await getGmailStatus(userId);

  let resume = null;
  if (campaign.resume) {
    const query = Resume.findOne({ _id: campaign.resume, user: userId });
    resume = await (withFile ? query.select('+data') : query);
  }

  const problems = [];

  if (campaign.status !== 'active') problems.push(`The campaign is ${campaign.status}. Make it active to send.`);

  // One email per person. These stay blocked until the user has checked Gmail
  if (existing?.status === 'sent') problems.push('This person has already been emailed.');
  if (existing?.status === 'sending') {
    problems.push('A send for this person is in progress or did not finish. Check your Gmail Sent folder before doing anything else.');
  }
  if (existing?.status === 'unknown') {
    problems.push('The last attempt may or may not have been sent. Check your Gmail Sent folder before doing anything else.');
  }

  if (outreach.stage !== 'approved' && existing?.status !== 'sent') {
    problems.push('This person is not at the approved stage.');
  }
  if (newest?.version !== draft.version) problems.push('Only the newest version of the draft can be sent.');
  if (draft.status !== 'approved') problems.push('The draft is not approved.');

  if (!contact) {
    problems.push('This contact was deleted.');
  } else {
    if (contact.status !== 'active') problems.push('This contact is archived.');
    if (await isSuppressed(userId, contact.email)) problems.push('This person is on your Do Not Contact list.');

    // The approval covers recipient, subject, text and resume. If any changed, it no longer counts
    const expected = approvalHash({
      email: contact.email,
      subject: draft.subject,
      body: draft.body,
      resumeId: campaign.resume,
    });
    if (draft.status === 'approved' && draft.approval?.hash !== expected) {
      problems.push('What you approved has changed (the email address, the text or the resume). Withdraw the approval and approve again.');
    }
  }

  // A line break in the subject could add hidden email headers
  if (/[\r\n]/.test(draft.subject)) problems.push('The subject contains a line break. Edit it to one line.');

  if (hasPlaceholder(`${draft.subject}\n${draft.body}`)) {
    problems.push('The text still has placeholder text such as [Name].');
  }

  if (!gmail.configured) problems.push('Gmail is not set up on this server.');
  else if (!gmail.account) problems.push('Connect Gmail first.');
  else if (gmail.account.status !== 'connected') problems.push('Gmail access ended. Reconnect Gmail.');
  else if (!gmail.account.canSend) problems.push('The permission to send is missing. Reconnect Gmail.');

  if (campaign.resume && !resume) problems.push('The resume chosen for this campaign no longer exists.');

  return { campaign, outreach, draft, contact, existing, gmail, resume, problems };
}

// What the page shows before the user decides. Reads only, sends nothing
export async function getSendPreview(userId, campaignId, outreachId, draftId) {
  const { draft, contact, existing, gmail, resume, problems } = await loadSendContext(
    userId,
    campaignId,
    outreachId,
    draftId
  );

  const last = existing?.events?.at(-1);
  return {
    ready: problems.length === 0,
    problems,
    from: gmail.account?.email ?? null,
    to: contact?.email ?? null,
    subject: draft.subject,
    attachment: resume ? { fileName: resume.fileName, size: resume.size } : null,
    // A clear refusal last time: it was not sent, and trying again is safe
    previousAttempt: existing?.status === 'failed' ? { at: last?.at ?? null, note: last?.note ?? '' } : null,
  };
}

// Says why a second claim was refused
async function explainExisting(userId, outreach) {
  const existing = await Message.findOne({ user: userId, outreach: outreach._id, kind: 'initial' });
  if (existing?.status === 'sent') return 'This person has already been emailed.';
  if (existing?.status === 'unknown') {
    return 'The last attempt may or may not have been sent. Check your Gmail Sent folder before doing anything else.';
  }
  return 'A send for this person is already in progress.';
}

// Takes the one allowed "send slot" for this person BEFORE calling Gmail.
// The unique index lets only one request win, even if the button is clicked twice
async function claim(userId, snapshot) {
  const events = (note) => ({ status: 'sending', at: new Date(), note });

  // A clear refusal last time means nothing was sent, so the same record is reused
  const retried = await Message.findOneAndUpdate(
    { user: userId, outreach: snapshot.outreach, kind: 'initial', status: 'failed' },
    {
      $set: { ...snapshot, status: 'sending' },
      $unset: { gmailMessageId: '', gmailThreadId: '', sentAt: '' },
      $push: { events: events('trying again after a refusal') },
    },
    { new: true }
  );
  if (retried) return retried;

  try {
    return await Message.create({
      user: userId,
      kind: 'initial',
      ...snapshot,
      status: 'sending',
      events: [events('claimed')],
    });
  } catch (error) {
    if (error.code === 11000) throw conflict(await explainExisting(userId, { _id: snapshot.outreach }));
    throw error;
  }
}

// Records the result. It only works while the record still says "sending",
// and a failure here is logged, never allowed to hide the real result
async function record(message, status, extra, note) {
  try {
    return await Message.findOneAndUpdate(
      { _id: message._id, status: 'sending' },
      { $set: { status, ...extra }, $push: { events: { status, at: new Date(), note } } },
      { new: true }
    );
  } catch (error) {
    console.error('[send] could not record the result', error.name);
    return null;
  }
}

// Sends ONE approved email. Everything is checked again right now, because the
// approval may be old. Nothing is retried automatically
export async function sendDraft(userId, campaignId, outreachId, draftId) {
  const context = await loadSendContext(userId, campaignId, outreachId, draftId, { withFile: true });
  const { campaign, outreach, draft, contact, gmail, resume, problems } = context;

  if (problems.length > 0) {
    throw conflict(
      'This email cannot be sent yet',
      problems.map((message) => ({ field: 'problems', message }))
    );
  }

  const from = gmail.account.email;
  const to = contact.email;

  // Everything that can fail safely is done BEFORE the send slot is taken
  const raw = await buildRawMessage({
    from,
    to,
    subject: draft.subject,
    body: draft.body,
    attachment: resume ? { fileName: resume.fileName, data: resume.data } : null,
  });
  const { accessToken } = await getAccessToken(userId);

  const message = await claim(userId, {
    outreach: outreach._id,
    campaign: campaign._id,
    contact: contact._id,
    draft: draft._id,
    draftVersion: draft.version,
    from,
    to,
    subject: draft.subject,
    approvalHash: draft.approval.hash,
    resumeId: resume?._id,
    resumeFileName: resume?.fileName,
  });

  const result = await sendMessage(accessToken, raw);

  if (result.outcome === 'sent') {
    const sentAt = new Date();
    await record(message, 'sent', { gmailMessageId: result.id, gmailThreadId: result.threadId, sentAt }, 'accepted by Gmail');

    // The email is out. The message record is the proof; these two updates only
    // keep the draft and the person in step, so a failure here is logged, not raised
    try {
      await Draft.findOneAndUpdate(
        { _id: draft._id, user: userId, status: 'approved' },
        { $set: { status: 'sent' }, $push: { statusHistory: { status: 'sent', at: sentAt } } }
      );
      await Outreach.updateOne({ _id: outreach._id, user: userId, stage: 'approved' }, { $set: { stage: 'sent' } });
    } catch (error) {
      console.error('[send] email sent, but the draft or stage was not updated', error.name);
    }

    return { status: 'sent', sentAt, from, to, subject: draft.subject, attachment: resume ? resume.fileName : null };
  }

  if (result.outcome === 'rejected') {
    await record(message, 'failed', {}, `refused by Gmail (${result.reason})`);
    throw new AppError(
      502,
      result.status === 429
        ? 'Gmail is limiting sending right now. Nothing was sent. Wait a while and try again'
        : `Gmail refused the email (${result.reason}). Nothing was sent. You can try again`
    );
  }

  // Unknown: it may have been sent. Never retried, and the person stays blocked
  await record(message, 'unknown', {}, `outcome unknown (${result.reason})`);
  throw new AppError(
    502,
    'We could not confirm whether Gmail sent this email. It may have been sent. Check your Gmail Sent folder before doing anything else. ReachFlow will not send it again by itself'
  );
}