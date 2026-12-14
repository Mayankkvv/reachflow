import { Router } from 'express';
import { check, disconnect, finishConnect, getStatus, startConnect } from '../controllers/gmail.controller.js';
import { gmailLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();

// The callback is a page visit, not a fetch call. If the login has expired the
// user should land on a page, not see raw JSON
router.get('/callback', async (req, res, next) => {
  try {
    await requireAuth(req, res, next);
  } catch (error) {
    if (error.status === 401) return res.redirect('/gmail?result=login');
    next(error);
  }
}, finishConnect);

router.use(requireAuth);
router.use(gmailLimiter);

router.get('/', getStatus);
router.post('/connect', startConnect);
router.post('/check', check);
router.delete('/', disconnect);

export default router;