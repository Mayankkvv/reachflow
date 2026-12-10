import argon2 from 'argon2';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

// Used when the email is unknown, so both failures take similar time
const dummyHash = argon2.hash('not-a-real-password');

// Allow-list of fields that may leave the server
export function toPublicUser(user) {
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

// Returns the full user document so the controller can create the session
export async function authenticateUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordOk = await argon2.verify(user?.passwordHash ?? (await dummyHash), password);

  // Same message for both cases: don't reveal which one was wrong
  if (!user || !passwordOk) {
    throw new AppError(401, 'Incorrect email or password');
  }
  return user;
}

export async function endSessions(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}