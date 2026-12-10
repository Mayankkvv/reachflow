import { Router } from 'express';
import { register } from '../controllers/auth.controller.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { registerSchema } from '../validators/auth.validator.js';

const router = Router();

// Runs left to right: limit, then validate, then create
router.post('/register', authLimiter, validate(registerSchema), register);

export default router;