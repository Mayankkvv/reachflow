import mongoose from 'mongoose';

// The pipeline stages from the project specification.
// "new" means the contact is linked to the campaign and nothing has happened yet.
// Later phases move an outreach through the other stages
export const OUTREACH_STAGES = [
  'new',
  'drafted',
  'approved',
  'scheduled',
  'sent',
  'replied',
  'referral-received',
  'declined',
  'no-response',
  'do-not-contact',
];

// One Outreach = one contact in one campaign
const outreachSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
    contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    stage: { type: String, enum: OUTREACH_STAGES, default: 'new' },
  },
  { timestamps: true }
);

// The same contact can be in a campaign only once. Different campaigns are fine
outreachSchema.index({ user: 1, campaign: 1, contact: 1 }, { unique: true });
// Makes "everything for this contact" fast, for example when the contact is deleted
outreachSchema.index({ user: 1, contact: 1 });

export const Outreach = mongoose.model('Outreach', outreachSchema);