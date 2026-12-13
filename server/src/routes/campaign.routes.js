import { Router } from 'express';
import {
  addCampaign,
  deleteCampaign,
  editCampaign,
  getMyCampaign,
  getMyCampaigns,
} from '../controllers/campaign.controller.js';
import { createOutreachDraft, getOutreachDrafts } from '../controllers/draft.controller.js';
import {
  getCampaignOutreach,
  linkContactsToCampaign,
  removeContactFromCampaign,
} from '../controllers/outreach.controller.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate, validateQuery } from '../middleware/validate.js';
import { campaignQuerySchema, campaignSchema } from '../validators/campaign.validator.js';
import { linkSchema, outreachQuerySchema } from '../validators/outreach.validator.js';

const router = Router();

router.use(requireAuth); // every campaign route needs a login

router.get('/', validateQuery(campaignQuerySchema), getMyCampaigns);
router.post('/', validate(campaignSchema), addCampaign);
router.get('/:id', getMyCampaign);
router.put('/:id', validate(campaignSchema), editCampaign);
router.delete('/:id', deleteCampaign);

// The contacts linked to a campaign (one Outreach record each)
router.get('/:id/outreach', validateQuery(outreachQuerySchema), getCampaignOutreach);
router.post('/:id/outreach', validate(linkSchema), linkContactsToCampaign);
router.delete('/:id/outreach/:outreachId', removeContactFromCampaign);

// AI drafts for one person in the campaign. Writing a draft never sends anything
router.get('/:id/outreach/:outreachId/drafts', getOutreachDrafts);
router.post('/:id/outreach/:outreachId/drafts', aiLimiter, createOutreachDraft);

export default router;