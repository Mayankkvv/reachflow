import { linkContacts, listOutreach, unlinkContact } from '../services/outreach.service.js';

export async function linkContactsToCampaign(req, res) {
  const report = await linkContacts(req.user.id, req.params.id, req.body.contactIds);

  res.json({ success: true, data: report });
}

export async function getCampaignOutreach(req, res) {
  const result = await listOutreach(req.user.id, req.params.id, res.locals.query);

  res.json({ success: true, data: result });
}

export async function removeContactFromCampaign(req, res) {
  await unlinkContact(req.user.id, req.params.id, req.params.outreachId);

  res.json({ success: true, message: 'Contact removed from the campaign' });
}