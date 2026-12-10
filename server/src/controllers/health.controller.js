import { setTimeout as sleep } from 'node:timers/promises';
import mongoose from 'mongoose';

async function isDatabaseUp() {
  // 1 means "connected"
  if (mongoose.connection.readyState !== 1) return false;

  // A ping proves the database really answers. Wait 3 seconds at most
  const ping = mongoose.connection.db
    .admin()
    .command({ ping: 1 })
    .then(() => true, () => false);
  const timeout = sleep(3000, false, { ref: false });

  return Promise.race([ping, timeout]);
}

export async function getHealth(req, res) {
  const databaseUp = await isDatabaseUp();

  res.status(databaseUp ? 200 : 503).json({
    success: databaseUp,
    data: {
      status: databaseUp ? 'ok' : 'degraded',
      database: databaseUp ? 'connected' : 'disconnected',
      uptimeSeconds: Math.floor(process.uptime()),
    },
  });
}