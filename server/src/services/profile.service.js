import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

async function findUserWithProfile(userId) {
  const user = await User.findById(userId).select('+profile');
  if (!user) throw new AppError(404, 'User not found');
  return user;
}

// null means the user has not saved a profile yet
export async function getProfile(userId) {
  const user = await findUserWithProfile(userId);
  return user.profile ? user.profile.toObject() : null;
}

export async function saveProfile(userId, profile) {
  const user = await findUserWithProfile(userId);
  user.profile = profile;
  await user.save(); // runs the Mongoose validation too
  return user.profile.toObject();
}