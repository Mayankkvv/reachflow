import mongoose from 'mongoose';

// What a schedule is doing:
//   scheduled : waiting for its time. The only state the user can cancel
//   running   : the worker picked it up and is sending right now
//   done      : the worker finished. "outcome" says how
//   cancelled : the user cancelled it before it ran
//   missed    : the worker was not running and the time passed by more than an hour. Nothing was sent
export const SCHEDULE_STATUSES = ['scheduled', 'running', 'done', 'cancelled', 'missed'];

// How a finished schedule ended:
//   sent    : Gmail accepted the email
//   refused : Gmail clearly said no. Nothing was sent
//   unknown : it MAY have been sent. The user checks the Gmail Sent folder (Step 26)
//   blocked : a safety check stopped it (Do Not Contact, edited text, Gmail disconnected...). Nothing was sent
export const SCHEDULE_OUTCOMES = ['sent', 'refused', 'unknown', 'blocked'];

// "The user approved this exact draft to go out at this exact time".
// MongoDB is the truth: the job in Redis is only a reminder (D-049)
const scheduleSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    outreach: { type: mongoose.Schema.Types.ObjectId, ref: 'Outreach', required: true },
    // Copied so a campaign or contact delete can find its schedules
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true },
    contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    draft: { type: mongoose.Schema.Types.ObjectId, ref: 'Draft', required: true },
    draftVersion: { type: Number, required: true },
    kind: { type: String, enum: ['initial'], default: 'initial' },

    sendAt: { type: Date, required: true },
    status: { type: String, enum: SCHEDULE_STATUSES, required: true },
    // Changes every time the person is scheduled. A job only counts if it carries the current
    // runId, so an old job (from a cancelled schedule) can never send anything
    runId: { type: String, required: true, maxlength: 40 },

    outcome: { type: String, enum: SCHEDULE_OUTCOMES },
    note: { type: String, maxlength: 200 },
    startedAt: { type: Date },

    // Short notes, oldest first, only ever added to. Never holds text, tokens or secrets
    events: [
      {
        _id: false,
        status: { type: String, enum: SCHEDULE_STATUSES },
        at: Date,
        note: { type: String, maxlength: 200 },
      },
    ],
  },
  { timestamps: true }
);

// One schedule per person (the same row is reused if the person is scheduled again).
// This index is what stops two schedules for the same email
scheduleSchema.index({ user: 1, outreach: 1, kind: 1 }, { unique: true });
// The worker looks for schedules that are waiting, or stuck while running
scheduleSchema.index({ status: 1, sendAt: 1 });
scheduleSchema.index({ user: 1, campaign: 1 });
scheduleSchema.index({ user: 1, contact: 1 });

export const Schedule = mongoose.model('Schedule', scheduleSchema);
