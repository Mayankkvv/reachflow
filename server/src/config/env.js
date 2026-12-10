// Read and validate environment variables once, when the server starts
function fail(message) {
  console.error(`Configuration error: ${message}`);
  process.exit(1);
}

const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  fail('PORT must be a number between 1 and 65535');
}

const mongoUri = process.env.MONGODB_URI?.trim();
if (!mongoUri) {
  fail('MONGODB_URI is missing. Add it to server/.env');
}
// Never print the URI itself: it contains the database password
if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
  fail('MONGODB_URI must start with mongodb:// or mongodb+srv://');
}
if (/[<>]/.test(mongoUri)) {
  fail('MONGODB_URI still contains < or >. Replace the placeholders');
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port,
  mongoUri,
});