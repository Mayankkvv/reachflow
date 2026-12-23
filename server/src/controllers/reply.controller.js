import { checkReplies, getReplies } from '../services/reply.service.js';

export async function getOutreachReplies(req, res) {
  const { id, outreachId } = req.params;
  res.json({ success: true, data: await getReplies(req.user.id, id, outreachId) });
}

export async function checkOutreachReplies(req, res) {
  const { id, outreachId } = req.params;
  const result = await checkReplies(req.user.id, id, outreachId);

  const message = !result.found
    ? 'Gmail could not find that email thread'
    : result.added > 0
      ? `Found ${result.added} new ${result.added === 1 ? 'message' : 'messages'}`
      : 'Nothing new';
  res.json({ success: true, message, data: result });
}
