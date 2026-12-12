import mongoose from 'mongoose';

// active: being worked on. paused: kept, but nothing should be sent.
// completed: finished (for example the job was filled)
export const CAMPAIGN_STATUSES = ['active', 'paused', 'completed'];

const text = (maxlength) => ({ type: String, trim: true, maxlength, default: '' });

const campaignSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    company: { type: String, required: true, trim: true, maxlength: 120 },
    roleTitle: { type: String, required: true, trim: true, maxlength: 120 },
    // The company's own job reference, for example "12345"
    jobId: text(60),
    jobUrl: text(200),
    location: text(120),
    // Pasted from a job post. Later phases treat it as data, never as instructions
    jobDescription: text(10000),
    notes: text(2000),
    // The resume attached to emails in this campaign. Empty means none chosen yet
    resume: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
    status: { type: String, enum: CAMPAIGN_STATUSES, default: 'active' },
  },
  { timestamps: true }
);

// Makes "my newest campaigns first" fast
campaignSchema.index({ user: 1, createdAt: -1 });
// Makes "which campaigns use this resume?" fast
campaignSchema.index({ user: 1, resume: 1 });

export const Campaign = mongoose.model('Campaign', campaignSchema);