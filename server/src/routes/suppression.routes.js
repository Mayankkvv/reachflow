import { Router } from 'express';
import { releaseEmail } from '../controllers/suppression.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { emailSchema } from '../validators/suppression.validator.js';

const router = Router();

router.use(requireAuth);

router.delete('/', validate(emailSchema), releaseEmail);

export default router;