import { Router } from 'express';
import {
  addCampaign,
  deleteCampaign,
  editCampaign,
  getMyCampaign,
  getMyCampaigns,
} from '../controllers/campaign.controller.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate, validateQuery } from '../middleware/validate.js';
import { campaignQuerySchema, campaignSchema } from '../validators/campaign.validator.js';

const router = Router();

router.use(requireAuth); // every campaign route needs a login

router.get('/', validateQuery(campaignQuerySchema), getMyCampaigns);
router.post('/', validate(campaignSchema), addCampaign);
router.get('/:id', getMyCampaign);
router.put('/:id', validate(campaignSchema), editCampaign);
router.delete('/:id', deleteCampaign);

export default router;