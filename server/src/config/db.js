import mongoose from 'mongoose';

export async function connectDB(uri) {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000, // give up after 10s instead of 30s
  });
  console.log(`MongoDB connected (database: ${mongoose.connection.name})`);

  // Registered after the first success; the driver reconnects by itself
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));
}

export async function disconnectDB() {
  await mongoose.disconnect();
}