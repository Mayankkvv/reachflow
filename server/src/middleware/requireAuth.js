import { User } from '../models/User.js';
import { toPublicUser } from '../services/auth.service.js';
import { AppError } from '../utils/AppError.js';
import { COOKIE_NAME, verifySessionToken } from '../utils/session.js';

const loginAgain = () => new AppError(401, 'Please log in');

// Put this in front of any route that needs a logged-in user
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw loginAgain();

  let payload;
  try {
    payload = verifySessionToken(token);
  } catch {
    throw loginAgain();
  }

  // The user must still exist and must not have logged out since
  const user = await User.findById(payload.sub);
  if (!user || user.tokenVersion !== payload.ver) throw loginAgain();

  req.user = toPublicUser(user);
  next();
}