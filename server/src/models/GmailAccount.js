import mongoose from 'mongoose';

export const GMAIL_STATUSES = ['connected', 'needs-reconnect'];

// The Gmail account a user connected. One per user.
// The refresh token is stored ENCRYPTED and is never returned by default queries:
// code must ask for it with .select('+encryptedRefreshToken')
const gmailAccountSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    googleSub: { type: String, required: true }, // Google's stable id for the account
    email: { type: String, required: true, lowercase: true, trim: true },
    encryptedRefreshToken: { type: String, required: true, select: false },
    scopes: { type: [String], default: [] }, // what the user actually allowed
    status: { type: String, enum: GMAIL_STATUSES, default: 'connected' },
    connectedAt: { type: Date, required: true },
    lastCheckedAt: { type: Date },
  },
  { timestamps: true }
);

export const GmailAccount = mongoose.model('GmailAccount', gmailAccountSchema);