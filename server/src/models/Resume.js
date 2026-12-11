import mongoose from 'mongoose';

const resumeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fileName: { type: String, required: true, maxlength: 104 },
    size: { type: Number, required: true },
    // Fingerprint of the content, used to detect the same file twice
    sha256: { type: String, required: true },
    // The PDF itself. Not loaded unless asked for with select('+data')
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true }
);

// One user cannot store the same file twice
resumeSchema.index({ user: 1, sha256: 1 }, { unique: true });

export const Resume = mongoose.model('Resume', resumeSchema);