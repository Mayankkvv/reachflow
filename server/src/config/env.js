// Read and validate environment variables once, when the server starts
function fail(message) {
  console.error(`Configuration error: ${message}`);
  process.exit(1);
}

const nodeEnv = process.env.NODE_ENV || 'development';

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

const jwtSecret = process.env.JWT_SECRET?.trim();
if (!jwtSecret || jwtSecret.length < 32 || /[<>]/.test(jwtSecret)) {
  fail('JWT_SECRET must be a random value of at least 32 characters');
}

// Used to fingerprint Do Not Contact emails. It is NOT the same as JWT_SECRET,
// so changing the login secret can never erase the Do Not Contact list
const suppressionKey = process.env.SUPPRESSION_KEY?.trim();
if (!suppressionKey || suppressionKey.length < 32 || /[<>]/.test(suppressionKey)) {
  fail('SUPPRESSION_KEY must be a random value of at least 32 characters');
}
if (suppressionKey === jwtSecret) {
  fail('SUPPRESSION_KEY must be different from JWT_SECRET');
}

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port,
  mongoUri,
  jwtSecret,
  suppressionKey,
});