import mongoose from 'mongoose';

export const RELATIONSHIP_TYPES = [
  'alumni',
  'college-senior',
  'hr',
  'recruiter',
  'employee',
  'other',
];

// "archived" hides a contact from daily work without deleting it
export const CONTACT_STATUSES = ['active', 'archived'];

const text = (maxlength) => ({ type: String, trim: true, maxlength, default: '' });

const contactSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    company: text(120),
    jobTitle: text(120),
    relationshipType: { type: String, enum: RELATIONSHIP_TYPES, default: 'other' },
    linkedinUrl: text(200),
    notes: text(2000),
    status: { type: String, enum: CONTACT_STATUSES, default: 'active' },
  },
  { timestamps: true }
);

// One user cannot add the same email twice. Different users can
contactSchema.index({ user: 1, email: 1 }, { unique: true });
// Makes "my newest contacts first" fast
contactSchema.index({ user: 1, createdAt: -1 });

export const Contact = mongoose.model('Contact', contactSchema);