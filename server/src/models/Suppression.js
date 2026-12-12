import mongoose from 'mongoose';

export const SUPPRESSION_REASONS = ['manual', 'opted-out'];

// One row per person who must never be contacted again.
// The email itself is NOT stored: only a keyed fingerprint (HMAC), so the
// block survives deleting the contact without keeping the address
const suppressionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    emailHash: { type: String, required: true },
    reason: { type: String, enum: SUPPRESSION_REASONS, default: 'manual' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// One block per person per user, enforced by the database
suppressionSchema.index({ user: 1, emailHash: 1 }, { unique: true });

export const Suppression = mongoose.model('Suppression', suppressionSchema);