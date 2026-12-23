import { getSettings, saveSettings } from '../services/sendSettings.service.js';

// The user ID always comes from the verified session, never from the request
export async function getMySendSettings(req, res) {
  const settings = await getSettings(req.user.id);
  res.json({ success: true, data: { settings } });
}

export async function updateMySendSettings(req, res) {
  const settings = await saveSettings(req.user.id, req.body);
  res.json({ success: true, message: 'Sending settings saved', data: { settings } });
}
