import mongoose from 'mongoose';

const text = (maxlength) => ({ type: String, trim: true, maxlength, default: '' });

// _id: false -> these are plain parts of a profile, not separate records
const projectSchema = new mongoose.Schema(
  {
    name: { ...text(80), required: true },
    description: text(1000),
    achievements: [{ type: String, trim: true, maxlength: 200 }],
    url: text(200),
  },
  { _id: false }
);

const experienceSchema = new mongoose.Schema(
  {
    title: { ...text(80), required: true },
    organization: { ...text(80), required: true },
    type: {
      type: String,
      enum: ['internship', 'full-time', 'part-time', 'freelance', 'other'],
      default: 'internship',
    },
    startDate: text(7), // "YYYY-MM"
    endDate: text(7), // empty means "present"
    description: text(1000),
  },
  { _id: false }
);

export const profileSchema = new mongoose.Schema(
  {
    fullName: { ...text(80), required: true },
    college: text(120),
    degree: text(120),
    graduationYear: { type: Number, min: 1950, max: 2100, default: null },
    introduction: text(1000),
    skills: [{ type: String, trim: true, maxlength: 40 }],
    projects: [projectSchema],
    experience: [experienceSchema],
    links: {
      github: text(200),
      linkedin: text(200),
      portfolio: text(200),
    },
  },
  { _id: false }
);