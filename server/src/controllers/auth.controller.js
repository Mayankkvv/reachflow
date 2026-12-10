import { registerUser } from '../services/auth.service.js';

export async function register(req, res) {
  // Express 5 sends errors from async functions to the error handler
  const user = await registerUser(req.body);

  res.status(201).json({ success: true, message: 'Account created', data: { user } });
}