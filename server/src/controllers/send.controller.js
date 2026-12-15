import { getSendPreview, sendDraft } from '../services/send.service.js';

export async function previewSend(req, res) {
  const { id, outreachId, draftId } = req.params;
  const preview = await getSendPreview(req.user.id, id, outreachId, draftId);

  res.json({ success: true, data: { preview } });
}

export async function sendOutreachDraft(req, res) {
  const { id, outreachId, draftId } = req.params;
  const sent = await sendDraft(req.user.id, id, outreachId, draftId);

  res.status(201).json({ success: true, message: 'Email sent', data: { sent } });
}