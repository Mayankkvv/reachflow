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