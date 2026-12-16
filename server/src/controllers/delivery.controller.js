import { getDelivery, resolveDelivery } from '../services/delivery.service.js';

export async function getOutreachDelivery(req, res) {
  const { id, outreachId } = req.params;
  const delivery = await getDelivery(req.user.id, id, outreachId);

  res.json({ success: true, data: { delivery } });
}

export async function resolveOutreachDelivery(req, res) {
  const { id, outreachId } = req.params;
  const { outcome } = req.body;
  const delivery = await resolveDelivery(req.user.id, id, outreachId, outcome);

  res.json({
    success: true,
    message: outcome === 'sent' ? 'Marked as sent' : 'Marked as not sent. You can try again',
    data: { delivery },
  });
}
