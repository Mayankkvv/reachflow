import { generateDraft, listDrafts } from '../services/draft.service.js';
import { changeDraftStatus, editDraft } from '../services/draftReview.service.js';

export async function createOutreachDraft(req, res) {
  const draft = await generateDraft(req.user.id, req.params.id, req.params.outreachId);

  res.status(201).json({ success: true, message: 'Draft written', data: { draft } });
}

export async function getOutreachDrafts(req, res) {
  const { person, drafts } = await listDrafts(req.user.id, req.params.id, req.params.outreachId);

  res.json({ success: true, data: { person, drafts } });
}

export async function updateOutreachDraft(req, res) {
  const { id, outreachId, draftId } = req.params;
  const draft = await editDraft(req.user.id, id, outreachId, draftId, req.body);

  res.status(201).json({
    success: true,
    message: `Saved as version ${draft.version}`,
    data: { draft },
  });
}

export async function setOutreachDraftStatus(req, res) {
  const { id, outreachId, draftId } = req.params;
  const draft = await changeDraftStatus(req.user.id, id, outreachId, draftId, req.body);

  res.json({ success: true, message: `Draft is now ${draft.status}`, data: { draft } });
}