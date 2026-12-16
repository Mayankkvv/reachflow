import { rateLimit } from 'express-rate-limit';

// At most 10 attempts per IP address every 15 minutes
function createLimiter(options) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many attempts. Try again later' },
    ...options,
  });
}

export const registerLimiter = createLimiter();

// Only failed logins count towards the limit
export const loginLimiter = createLimiter({ skipSuccessfulRequests: true });

export const uploadLimiter = createLimiter({ limit: 20 });

export const importLimiter = createLimiter({ limit: 30 });

// Every draft costs AI usage, so each logged-in user gets a limit of their own.
// (Counting by IP address would make people on the same network share one limit)
export const aiLimiter = createLimiter({ limit: 30, keyGenerator: (req) => req.user.id });

// Connecting, checking and disconnecting Gmail: a limit for each logged-in user
export const gmailLimiter = createLimiter({ limit: 30, keyGenerator: (req) => req.user.id });

// Sending real email. A small limit for each logged-in user, on top of the one-email-per-person rule
export const sendLimiter = createLimiter({ limit: 20, keyGenerator: (req) => req.user.id });

// Checking the queue and sending test pings: a limit for each logged-in user
export const queueLimiter = createLimiter({ limit: 60, keyGenerator: (req) => req.user.id });
