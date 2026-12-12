import { removeSuppression } from '../services/suppression.service.js';
import { AppError } from '../utils/AppError.js';

// For someone whose contact was deleted, so the Contacts screen cannot reach them
export async function releaseEmail(req, res) {
  const removed = await removeSuppression(req.user.id, req.body.email);
  if (!removed) throw new AppError(404, 'That email is not on your Do Not Contact list');

  res.json({ success: true, message: 'Removed from your Do Not Contact list' });
}