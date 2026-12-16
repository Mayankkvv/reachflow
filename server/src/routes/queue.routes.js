import { Router } from 'express';
import { ping, pingResult, status } from '../controllers/queue.controller.js';
import { queueLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

router.use(requireAuth);
router.use(queueLimiter);

router.get('/', status);
router.post('/ping', ping);
router.get('/ping/:jobId', pingResult);

export default router;
