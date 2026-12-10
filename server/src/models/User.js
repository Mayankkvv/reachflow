import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true, // creates a unique index in MongoDB
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    // select: false -> normal queries never return the hash
    passwordHash: { type: String, required: true, select: false },
    // Increased on logout, which makes older login tokens invalid
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true } // adds createdAt and updatedAt
);

export const User = mongoose.model('User', userSchema);