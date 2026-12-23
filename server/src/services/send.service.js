import { describeWindow, isInWindow } from '../utils/sendWindow.js';
import { countForDay, countNearby, loadSettings } from './sendSettings.service.js';
import { withOptOut } from '../utils/optOut.js';
import mongoose from 'mongoose';
import { Contact } from '../models/Contact.js';
import { Draft } from '../models/Draft.js';
import { Message } from '../models/Message.js';
import { Resume } from '../models/Resume.js';
import { AppError } from '../utils/AppError.js';
import { approvalHash } from '../utils/approvalHash.js';
import { hasPlaceholder } from '../validators/aiDraft.validator.js';
import { findCampaign } from './campaign.service.js';
import { syncAfterSend } from './delivery.service.js';
import { findOutreach } from './draft.service.js';
import { getAccessToken, getGmailStatus } from './gmail.service.js';
import { sendMessage } from './google.service.js';
import { buildRawMessage } from './mime.service.js';
import { isSuppressed } from './suppression.service.js';

const conflict = (message, errors) => new AppError(409, message, errors);

// Loads everything a send depends on, then lists every reason it must NOT happen yet.
// The preview shows this list, and the real send refuses if it is not empty,
// so the two can never disagree
// "scheduled: true" is the worker sending an email the user scheduled earlier. Then the draft
// and the person must be at the "scheduled" step instead of "approved"; everything else is identical
//
// Sending hours and the daily limit (Step 31):
//  - the daily limit is checked for EVERY send: the day of `at` (default: now)
//  - the sending hours are checked for scheduled sends: when scheduling (`at` = the chosen time,
//    enforceWindow: true) and when the worker sends (now). A click on "Send now" is the user's own
//    decision at that moment, so the hours do not stop it
export async function loadSendContext(
  userId,
  campaignId,
  outreachId,
  draftId,
  { withFile = false, scheduled = false, at = null, enforceWindow = scheduled } = {}
) {
  const step = scheduled ? 'scheduled' : 'approved';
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

  if (outreach.stage !== step && existing?.status !== 'sent') {
    problems.push(scheduled ? 'This person is no longer at the scheduled stage.' : 'This person is not at the approved stage.');
  }
  if (newest?.version !== draft.version) problems.push('Only the newest version of the draft can be sent.');
  if (draft.status !== step) problems.push(scheduled ? 'The draft is no longer scheduled.' : 'The draft is not approved.');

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
    if (draft.status === step && draft.approval?.hash !== expected) {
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

  const settings = await loadSettings(userId);
  const when = at ?? new Date();
  if (enforceWindow && !isInWindow(settings, when)) {
    problems.push(
      `${at ? 'That time is' : 'Right now is'} outside your sending hours (${describeWindow(settings)}). Choose another time, or change your sending hours.`
    );
  }
  // Gap between emails (Step 32). A worker that is a minute late must not block the next email,
  // so the worker's own check allows one minute less than the gap
  if (existing?.status !== 'sent' && settings.minGapMinutes > 0) {
    const ahead = Boolean(at) && at.getTime() > Date.now();
    const minutes = scheduled && !ahead ? settings.minGapMinutes - 1 : settings.minGapMinutes;
    if (minutes > 0) {
      const near = await countNearby(userId, when, minutes * 60 * 1000, {
        exceptOutreach: outreach._id,
        includeSchedules: ahead,
      });
      if (near > 0) {
        problems.push(
          ahead
            ? `Another email is sent or scheduled within ${settings.minGapMinutes} minutes of that time. Keep at least ${settings.minGapMinutes} minutes between emails, or change the gap in your sending settings.`
            : `Another email went out less than ${settings.minGapMinutes} minutes ago. Wait a few minutes, or change the gap in your sending settings.`
        );
      }
    }
  }
  if (existing?.status !== 'sent') {
    const { used, planned } = await countForDay(userId, settings, when, { exceptOutreach: outreach._id });
    if (used + planned >= settings.dailyLimit) {
      problems.push(
        `Your daily limit of ${settings.dailyLimit} emails is reached for ${at ? 'that day' : 'today'} (${used} sent${planned ? `, ${planned} already scheduled` : ''}). Choose another day, or change the limit.`
      );
    }
  }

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
    // The exact text that will go out: the approved text plus the opt-out line (D-041)
    body: withOptOut(draft.body),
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

// Does the send itself, after every check passed. Takes the send slot BEFORE calling Gmail,
// and says what happened as a plain result. It never retries.
//   { outcome: 'sent', sentAt, from, to, subject, attachment }
//   { outcome: 'rejected', status, reason }   Gmail clearly refused: nothing was sent
//   { outcome: 'unknown', reason }            it MAY have been sent
// Errors thrown from here (AppError 409 and similar) all happen BEFORE the slot is taken
async function performSend(userId, { campaign, outreach, draft, contact, gmail, resume }) {
  const from = gmail.account.email;
  const to = contact.email;

  // Everything that can fail safely is done BEFORE the send slot is taken
  const raw = await buildRawMessage({
    from,
    to,
    subject: draft.subject,
    body: withOptOut(draft.body),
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
      await syncAfterSend(userId, message, sentAt);
    } catch (error) {
      // The next time the page loads, the delivery check repairs it
      console.error('[send] email sent, but the draft or stage was not updated', error.name);
    }

    return { outcome: 'sent', sentAt, from, to, subject: draft.subject, attachment: resume ? resume.fileName : null };
  }

  if (result.outcome === 'rejected') {
    await record(message, 'failed', {}, `refused by Gmail (${result.reason})`);
    return { outcome: 'rejected', status: result.status, reason: result.reason };
  }

  // Unknown: it may have been sent. Never retried, and the person stays blocked
  await record(message, 'unknown', {}, `outcome unknown (${result.reason})`);
  return { outcome: 'unknown', reason: result.reason };
}

// Sends ONE approved email, because the user clicked Send. Everything is checked again
// right now, because the approval may be old. Nothing is retried automatically
export async function sendDraft(userId, campaignId, outreachId, draftId) {
  const context = await loadSendContext(userId, campaignId, outreachId, draftId, { withFile: true });

  if (context.problems.length > 0) {
    throw conflict(
      'This email cannot be sent yet',
      context.problems.map((message) => ({ field: 'problems', message }))
    );
  }

  const result = await performSend(userId, context);

  if (result.outcome === 'sent') {
    const { sentAt, from, to, subject, attachment } = result;
    return { status: 'sent', sentAt, from, to, subject, attachment };
  }

  if (result.outcome === 'rejected') {
    throw new AppError(
      502,
      result.status === 429
        ? 'Gmail is limiting sending right now. Nothing was sent. Wait a while and try again'
        : `Gmail refused the email (${result.reason}). Nothing was sent. You can try again`
    );
  }

  throw new AppError(
    502,
    'We could not confirm whether Gmail sent this email. It may have been sent. Check your Gmail Sent folder before doing anything else. ReachFlow will not send it again by itself'
  );
}

// Sends an email the user scheduled earlier. Called by the worker, never by a request.
// It runs the SAME checks as a click on Send, so anything that changed since scheduling
// (Do Not Contact, an edit, a disconnected Gmail...) stops it. It answers with a plain result:
//   sent | refused (Gmail said no, nothing sent) | unknown (may have been sent) | blocked (nothing sent)
export async function sendScheduled(userId, schedule) {
  let context;
  try {
    context = await loadSendContext(userId, schedule.campaign, schedule.outreach, schedule.draft, {
      withFile: true,
      scheduled: true,
    });
  } catch (error) {
    if (error instanceof AppError) return { outcome: 'blocked', note: error.message.slice(0, 200) };
    throw error;
  }

  if (context.problems.length > 0) return { outcome: 'blocked', note: context.problems[0].slice(0, 200) };
  // The schedule belongs to one exact version of the draft
  if (String(context.draft._id) !== String(schedule.draft) || context.draft.version !== schedule.draftVersion) {
    return { outcome: 'blocked', note: 'The draft is not the version that was scheduled.' };
  }

  let result;
  try {
    result = await performSend(userId, context);
  } catch (error) {
    // Happens before the send slot is taken (Gmail access ended, a slot already used...)
    if (error instanceof AppError) return { outcome: 'blocked', note: error.message.slice(0, 200) };
    throw error;
  }

  if (result.outcome === 'sent') return { outcome: 'sent', note: 'accepted by Gmail' };
  if (result.outcome === 'rejected') {
    return { outcome: 'refused', note: `Gmail refused the email (${result.reason}). Nothing was sent`.slice(0, 200) };
  }
  return { outcome: 'unknown', note: 'It may have been sent. Check your Gmail Sent folder' };
}
