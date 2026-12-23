import { Router } from 'express';
import {
  addCampaign,
  deleteCampaign,
  editCampaign,
  getMyCampaign,
  getMyCampaigns,
} from '../controllers/campaign.controller.js';
import {
  createOutreachDraft,
  getOutreachDrafts,
  setOutreachDraftStatus,
  updateOutreachDraft,
} from '../controllers/draft.controller.js';
import { getOutreachDelivery, resolveOutreachDelivery } from '../controllers/delivery.controller.js';
import {
  cancelOutreachSchedule,
  createOutreachSchedule,
  getOutreachSchedule,
} from '../controllers/schedule.controller.js';
import { checkOutreachReplies, getOutreachReplies } from '../controllers/reply.controller.js';
import { previewSend, sendOutreachDraft } from '../controllers/send.controller.js';
import {
  getCampaignOutreach,
  linkContactsToCampaign,
  removeContactFromCampaign,
} from '../controllers/outreach.controller.js';
import { aiLimiter, gmailLimiter, sendLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate, validateQuery } from '../middleware/validate.js';
import { campaignQuerySchema, campaignSchema } from '../validators/campaign.validator.js';
import { resolveSchema } from '../validators/delivery.validator.js';
import { scheduleSchema } from '../validators/schedule.validator.js';
import { draftStatusSchema, editDraftSchema } from '../validators/draft.validator.js';
import { linkSchema, outreachQuerySchema } from '../validators/outreach.validator.js';
import { sendSchema } from '../validators/send.validator.js';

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

// Drafts for one person in the campaign. Only the /send route below sends an email
router.get('/:id/outreach/:outreachId/drafts', getOutreachDrafts);
router.post('/:id/outreach/:outreachId/drafts', aiLimiter, createOutreachDraft);

// Review: editing makes a NEW version; the status route is how a draft is approved
router.put('/:id/outreach/:outreachId/drafts/:draftId', validate(editDraftSchema), updateOutreachDraft);
router.post(
  '/:id/outreach/:outreachId/drafts/:draftId/status',
  validate(draftStatusSchema),
  setOutreachDraftStatus
);

// Sending. The preview only reads. The send needs the draft to be approved AND its own
// confirm: true, and it is checked again from scratch at that moment
router.get('/:id/outreach/:outreachId/drafts/:draftId/send-preview', previewSend);
router.post(
  '/:id/outreach/:outreachId/drafts/:draftId/send',
  sendLimiter,
  validate(sendSchema),
  sendOutreachDraft
);

// What happened to this person's email. The resolve route is for an email whose outcome ReachFlow
// could not confirm: the user checks their Gmail Sent folder and says what they found.
// It never sends anything
router.get('/:id/outreach/:outreachId/delivery', getOutreachDelivery);
router.post(
  '/:id/outreach/:outreachId/delivery/resolve',
  gmailLimiter,
  validate(resolveSchema),
  resolveOutreachDelivery
);

// Scheduling. Nothing is sent by these routes: the worker sends at the chosen time, after the
// same checks as Send. Cancelling is never rate limited: it can only stop an email
router.get('/:id/outreach/:outreachId/schedule', getOutreachSchedule);
router.post(
  '/:id/outreach/:outreachId/drafts/:draftId/schedule',
  sendLimiter,
  validate(scheduleSchema),
  createOutreachSchedule
);
router.delete('/:id/outreach/:outreachId/schedule', cancelOutreachSchedule);

// Replies (Step 33). Reading what was found is free. Checking asks Gmail about ONE saved thread,
// so it is rate limited like the other Gmail calls. Neither route sends or changes anything else
router.get('/:id/outreach/:outreachId/replies', getOutreachReplies);
router.post('/:id/outreach/:outreachId/replies/check', gmailLimiter, checkOutreachReplies);

export default router;
