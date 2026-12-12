import {
  createCampaign,
  getCampaign,
  listCampaigns,
  removeCampaign,
  updateCampaign,
} from '../services/campaign.service.js';

export async function getMyCampaigns(req, res) {
  const result = await listCampaigns(req.user.id, res.locals.query);

  res.json({ success: true, data: result });
}

export async function addCampaign(req, res) {
  const campaign = await createCampaign(req.user.id, req.body);

  res.status(201).json({ success: true, message: 'Campaign created', data: { campaign } });
}

export async function getMyCampaign(req, res) {
  const campaign = await getCampaign(req.user.id, req.params.id);

  res.json({ success: true, data: { campaign } });
}

export async function editCampaign(req, res) {
  const campaign = await updateCampaign(req.user.id, req.params.id, req.body);

  res.json({ success: true, message: 'Campaign saved', data: { campaign } });
}

export async function deleteCampaign(req, res) {
  await removeCampaign(req.user.id, req.params.id);

  res.json({ success: true, message: 'Campaign deleted' });
}