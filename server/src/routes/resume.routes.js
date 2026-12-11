import { Router } from 'express';
import {
  deleteResume,
  downloadResume,
  getMyResumes,
  uploadResume,
} from '../controllers/resume.controller.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { uploadResumeFile } from '../middleware/upload.js';

const router = Router();

// Login is checked first, so strangers cannot make the server read files
router.use(requireAuth);

router.get('/', getMyResumes);
router.post('/', uploadLimiter, uploadResumeFile, uploadResume);
router.get('/:id/file', downloadResume);
router.delete('/:id', deleteResume);

export default router;