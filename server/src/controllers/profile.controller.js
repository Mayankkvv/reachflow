import { getProfile, saveProfile } from '../services/profile.service.js';

// The user ID always comes from the verified session, never from the request
export async function getMyProfile(req, res) {
  const profile = await getProfile(req.user.id);

  res.json({ success: true, data: { profile } });
}

export async function updateMyProfile(req, res) {
  const profile = await saveProfile(req.user.id, req.body);

  res.json({ success: true, message: 'Profile saved', data: { profile } });
}