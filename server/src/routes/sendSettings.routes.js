import { Router } from 'express';
import { getMySendSettings, updateMySendSettings } from '../controllers/sendSettings.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { sendSettingsSchema } from '../validators/sendSettings.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/', getMySendSettings);
router.put('/', validate(sendSettingsSchema), updateMySendSettings);

export default router;
