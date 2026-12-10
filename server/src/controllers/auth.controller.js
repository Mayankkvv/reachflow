import {
  authenticateUser,
  endSessions,
  registerUser,
  toPublicUser,
} from '../services/auth.service.js';
import { clearSessionCookie, setSessionCookie } from '../utils/session.js';

// Express 5 sends errors from async functions to the error handler
export async function register(req, res) {
  const user = await registerUser(req.body);

  res.status(201).json({ success: true, message: 'Account created', data: { user } });
}

export async function login(req, res) {
  const user = await authenticateUser(req.body);
  setSessionCookie(res, user); // the token goes in the cookie, never in the body

  res.json({ success: true, message: 'Logged in', data: { user: toPublicUser(user) } });
}

export function getCurrentUser(req, res) {
  res.json({ success: true, data: { user: req.user } });
}

export async function logout(req, res) {
  await endSessions(req.user.id);
  clearSessionCookie(res);

  res.json({ success: true, message: 'Logged out' });
}