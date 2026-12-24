import mongoose from 'mongoose';

// What happened to one email:
//   sending : we claimed it and are calling Gmail right now
//   sent    : Gmail accepted it (we have its ids)
//   failed  : Gmail clearly refused it, so it was NOT sent. Safe to try again
//   unknown : we could not tell (timeout, Gmail error). It MAY have been sent.
//             It is never retried automatically
export const MESSAGE_STATUSES = ['sending', 'sent', 'failed', 'unknown'];
// Follow-ups (a later phase) add their own kinds
export const MESSAGE_KINDS = ['initial'];

// One send. The audit trail of what left ReachFlow, to whom, and with which approval
const messageSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    outreach: { type: mongoose.Schema.Types.ObjectId, ref: 'Outreach', required: true },
    // Copied so a campaign or contact delete can find its messages
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
    contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    draft: { type: mongoose.Schema.Types.ObjectId, ref: 'Draft', required: true },
    draftVersion: { type: Number, required: true },
    kind: { type: String, enum: MESSAGE_KINDS, default: 'initial' },
    status: { type: String, enum: MESSAGE_STATUSES, required: true },

    // Exactly what was sent. The text itself is in the draft version, which never changes
    from: { type: String, required: true },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    approvalHash: { type: String, required: true, maxlength: 64 },
    resumeId: { type: mongoose.Schema.Types.ObjectId },
    resumeFileName: { type: String },

    // Gmail's ids, kept so replies can be matched to this email later
    gmailMessageId: { type: String },
    gmailThreadId: { type: String },
    sentAt: { type: Date },
    // Last time Gmail was asked about this thread for replies (by the button or the worker)
    replyCheckedAt: { type: Date },

    // Short notes, oldest first, only ever added to. Never holds text, tokens or secrets
    events: [
      {
        _id: false,
        status: { type: String, enum: MESSAGE_STATUSES },
        at: Date,
        note: { type: String, maxlength: 200 },
      },
    ],
  },
  { timestamps: true }
);

// ONE initial email per person per campaign. This index is what stops a double click,
// a retry, or a second draft version from sending the same person twice
messageSchema.index({ user: 1, outreach: 1, kind: 1 }, { unique: true });
messageSchema.index({ user: 1, campaign: 1 });
messageSchema.index({ user: 1, contact: 1 });
// Later: find the email a Gmail thread belongs to
messageSchema.index({ user: 1, gmailThreadId: 1 }, { sparse: true });
// The worker's reply polling looks for sent emails that are due a check
messageSchema.index({ kind: 1, status: 1, replyCheckedAt: 1 });

export const Message = mongoose.model('Message', messageSchema);
