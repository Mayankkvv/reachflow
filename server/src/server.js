import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import app from './app.js';
import { closeOutreachQueue } from './queues/outreachQueue.js';

async function startServer() {
  // Connect first: don't accept requests we cannot serve
  try {
    await connectDB(env.mongoUri);
  } catch (error) {
    console.error('Could not connect to MongoDB:', error.message);
    process.exit(1);
  }

  const server = app.listen(env.port, (error) => {
    if (error) {
      console.error('Server failed to start:', error.message);
      process.exit(1);
    }
    console.log(`ReachFlow API listening on http://localhost:${env.port}`);
  });

  // Ctrl+C (SIGINT) or a host restart (SIGTERM): finish requests, then close
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(async () => {
        await closeOutreachQueue().catch(() => {});
        await disconnectDB();
        process.exit(0);
      });
    });
  }
}

startServer();
