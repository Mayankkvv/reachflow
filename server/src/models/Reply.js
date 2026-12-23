import mongoose from 'mongoose';

export const REPLY_KINDS = ['reply', 'auto-reply', 'bounce'];

// "Something came back in the Gmail thread of an email we sent".
// Only facts from labels and headers are kept: who it came from, when, and what kind it is.
// The text of the answer is never read, so it can never be stored here
const replySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    outreach: { type: mongoose.Schema.Types.ObjectId, ref: 'Outreach', required: true },
    // Copied so a campaign or contact delete can find its replies
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
    contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },

    gmailThreadId: { type: String, required: true },
    gmailMessageId: { type: String, required: true },
    kind: { type: String, enum: REPLY_KINDS, required: true },
    fromAddress: { type: String, required: true, maxlength: 320 },
    receivedAt: { type: Date },
    detectedAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// Checking twice finds the same Gmail message twice. This index makes it one record
replySchema.index({ user: 1, gmailMessageId: 1 }, { unique: true });
replySchema.index({ user: 1, outreach: 1, receivedAt: 1 });
replySchema.index({ user: 1, campaign: 1 });
replySchema.index({ user: 1, contact: 1 });

export const Reply = mongoose.model('Reply', replySchema);
