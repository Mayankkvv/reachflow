import { Router } from 'express';
import { overview } from '../controllers/overview.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.use(requireAuth);
router.get('/', overview);

export default router;
