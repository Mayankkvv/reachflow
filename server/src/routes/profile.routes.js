import { Router } from 'express';
import { getMyProfile, updateMyProfile } from '../controllers/profile.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { profileSchema } from '../validators/profile.validator.js';

const router = Router();

router.use(requireAuth); // every profile route needs a login

router.get('/', getMyProfile);
router.put('/', validate(profileSchema), updateMyProfile);

export default router;