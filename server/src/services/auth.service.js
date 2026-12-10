import argon2 from 'argon2';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

// Allow-list of fields that may leave the server
function toPublicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export async function registerUser({ name, email, password }) {
  // Argon2id with a random salt (both are the library's defaults)
  const passwordHash = await argon2.hash(password);

  try {
    const user = await User.create({ name, email, passwordHash });
    return toPublicUser(user);
  } catch (error) {
    // 11000 = MongoDB's "duplicate key" error from the unique index
    if (error.code === 11000) {
      throw new AppError(409, 'An account with this email already exists');
    }
    throw error;
  }
}