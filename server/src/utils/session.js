import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const COOKIE_NAME = 'rf_session';
const SESSION_SECONDS = 24 * 60 * 60; // 1 day

const cookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it
  sameSite: 'lax', // not sent with cross-site POST requests
  secure: env.isProduction, // HTTPS only in production
  path: '/',
};

export function setSessionCookie(res, user) {
  const token = jwt.sign({ ver: user.tokenVersion }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: SESSION_SECONDS,
    subject: user._id.toString(),
  });

  res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SESSION_SECONDS * 1000 });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

// Throws if the token is expired, changed or signed with another secret
export function verifySessionToken(token) {
  return jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
}