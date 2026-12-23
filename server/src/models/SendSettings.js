import mongoose from 'mongoose';
import { DEFAULT_SETTINGS, MAX_DAILY_LIMIT, MAX_GAP_MINUTES } from '../utils/sendWindow.js';

// One row per user: when ReachFlow may send for them and how many emails a day.
// No row means the defaults apply, so nothing has to be created at sign-up
const sendSettingsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    timeZone: { type: String, required: true, default: DEFAULT_SETTINGS.timeZone, maxlength: 64 },
    days: { type: [Number], default: () => [...DEFAULT_SETTINGS.days] },
    startTime: { type: String, required: true, default: DEFAULT_SETTINGS.startTime, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    endTime: { type: String, required: true, default: DEFAULT_SETTINGS.endTime, match: /^(?:([01]\d|2[0-3]):[0-5]\d|24:00)$/ },
    dailyLimit: { type: Number, required: true, default: DEFAULT_SETTINGS.dailyLimit, min: 1, max: MAX_DAILY_LIMIT },
    // Rows saved before Step 32 have no value: Mongoose fills in the default when it reads them
    minGapMinutes: { type: Number, required: true, default: DEFAULT_SETTINGS.minGapMinutes, min: 0, max: MAX_GAP_MINUTES },
  },
  { timestamps: true }
);

export const SendSettings = mongoose.model('SendSettings', sendSettingsSchema);
