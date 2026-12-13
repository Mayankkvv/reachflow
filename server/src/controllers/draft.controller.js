import { generateDraft, listDrafts } from '../services/draft.service.js';

export async function createOutreachDraft(req, res) {
  const draft = await generateDraft(req.user.id, req.params.id, req.params.outreachId);

  res.status(201).json({ success: true, message: 'Draft written', data: { draft } });
}

export async function getOutreachDrafts(req, res) {
  const drafts = await listDrafts(req.user.id, req.params.id, req.params.outreachId);

  res.json({ success: true, data: { drafts } });
}