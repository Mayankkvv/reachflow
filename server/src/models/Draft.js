import mongoose from 'mongoose';

// The statuses from the project specification. Step 21 only creates "drafted".
// The review and approval steps use the others later
export const DRAFT_STATUSES = ['drafted', 'under-review', 'approved', 'scheduled', 'sent', 'skipped'];

// Who wrote this version: the AI, or the user (when they edit a draft later)
export const DRAFT_SOURCES = ['ai', 'user'];

// A fact the AI said it used. The text is saved too, so the record still shows
// what the AI was allowed to say even after the profile or contact changes
const factSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, maxlength: 10 },
    text: { type: String, required: true, maxlength: 400 },
  },
  { _id: false }
);

// How the AI produced this draft. Kept as part of the audit trail
const aiSchema = new mongoose.Schema(
  {
    model: { type: String, maxlength: 100 },
    promptVersion: { type: String, maxlength: 40 },
    personalizationReason: { type: String, maxlength: 500 },
    factsUsed: [factSchema],
    missingInfo: [{ type: String, maxlength: 200 }],
    unsupportedClaims: [{ type: String, maxlength: 300 }],
    // Problems our own checks found, such as placeholders or unknown links
    warnings: [{ type: String, maxlength: 300 }],
    usage: {
      promptTokens: Number,
      completionTokens: Number,
      totalTokens: Number,
    },
  },
  { _id: false }
);

const approvalSchema = new mongoose.Schema(
  {
    hash: { type: String, required: true, maxlength: 64 },
    approvedAt: { type: Date, required: true },
    // True when the draft had warnings or unsupported claims and the user confirmed them
    acknowledgedWarnings: { type: Boolean, default: false },
  },
  { _id: false }
);

// Each generated or edited text is a new version. The text of a version is never
// changed; only its status and approval are
const draftSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    outreach: { type: mongoose.Schema.Types.ObjectId, ref: 'Outreach', required: true },
    // Copied from the outreach so a campaign or contact delete can find its drafts
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
    contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    version: { type: Number, required: true, min: 1 },
    status: { type: String, enum: DRAFT_STATUSES, default: 'drafted' },
    source: { type: String, enum: DRAFT_SOURCES, default: 'ai' },
    subject: { type: String, required: true, trim: true, maxlength: 150 },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    // For a version written by the user: the version it was edited from
    basedOnVersion: { type: Number, min: 1 },
    // Problems our checks found in THIS exact text. Left unset on older drafts,
    // which kept them inside "ai" (see toPublicDraft)
    warnings: { type: [{ type: String, maxlength: 300 }], default: undefined },
    // Only set while the draft is approved. "hash" fingerprints exactly what was
    // approved (recipient, subject, text and resume). Phase 6 compares it before sending
    approval: { type: approvalSchema },
    // Every status this version has had, oldest first. Only ever added to
    statusHistory: [{ _id: false, status: { type: String, enum: DRAFT_STATUSES }, at: Date }],
    ai: aiSchema,
  },
  { timestamps: true }
);

// Version numbers are unique per outreach: two requests at the same moment
// cannot both create version 3
draftSchema.index({ user: 1, outreach: 1, version: 1 }, { unique: true });
// Make deleting a campaign's or a contact's drafts fast
draftSchema.index({ user: 1, campaign: 1 });
draftSchema.index({ user: 1, contact: 1 });

export const Draft = mongoose.model('Draft', draftSchema);