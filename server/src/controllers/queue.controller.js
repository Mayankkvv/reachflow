import { enqueuePing, getPing, getQueueStatus } from '../services/queue.service.js';

export async function status(req, res) {
  res.json({ success: true, data: await getQueueStatus() });
}

export async function ping(req, res) {
  const data = await enqueuePing(req.user.id);
  res.status(202).json({ success: true, data }); // 202: accepted, the worker does it later
}

export async function pingResult(req, res) {
  res.json({ success: true, data: await getPing(req.user.id, req.params.jobId) });
}
