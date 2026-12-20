import { cancelSchedule, createSchedule, getSchedule } from '../services/schedule.service.js';

export async function getOutreachSchedule(req, res) {
  const { id, outreachId } = req.params;
  res.json({ success: true, data: { schedule: await getSchedule(req.user.id, id, outreachId) } });
}

export async function createOutreachSchedule(req, res) {
  const { id, outreachId, draftId } = req.params;
  const schedule = await createSchedule(req.user.id, id, outreachId, draftId, req.body.sendAt);

  res.status(201).json({ success: true, message: 'Email scheduled', data: { schedule } });
}

export async function cancelOutreachSchedule(req, res) {
  const { id, outreachId } = req.params;
  res.json({ success: true, message: 'Schedule cancelled', data: { schedule: await cancelSchedule(req.user.id, id, outreachId) } });
}
