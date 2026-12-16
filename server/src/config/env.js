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

// The AI key is optional: without it the app runs, and AI features say they
// are not set up. It is never printed or sent to the browser
const groqApiKey = process.env.GROQ_API_KEY?.trim() || undefined;
if (groqApiKey && (groqApiKey.length < 20 || /[\s<>]/.test(groqApiKey))) {
  fail('GROQ_API_KEY looks wrong. Paste the whole key with no spaces, or leave it empty');
}

// Check the current list at https://console.groq.com/docs/models before changing it
const groqModel = process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b';
if (!/^[\w./-]+$/.test(groqModel)) {
  fail('GROQ_MODEL must be a model ID such as openai/gpt-oss-120b');
}

// Gmail connection (optional). All three Google settings go together: without
// them the app runs and the Gmail page says Gmail is not set up.
// The client secret is never printed or sent to the browser
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || undefined;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || undefined;
const googleRedirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() || undefined;
const googleSettings = [googleClientId, googleClientSecret, googleRedirectUri];

if (googleSettings.some(Boolean) && !googleSettings.every(Boolean)) {
  fail('GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI must all be set, or all left empty');
}
if (googleClientId && !googleClientId.endsWith('.apps.googleusercontent.com')) {
  fail('GOOGLE_CLIENT_ID must end with .apps.googleusercontent.com. Copy the whole Client ID');
}
if (googleClientSecret && /[\s<>]/.test(googleClientSecret)) {
  fail('GOOGLE_CLIENT_SECRET looks wrong. Paste it with no spaces');
}
if (googleRedirectUri) {
  let redirect;
  try {
    redirect = new URL(googleRedirectUri);
  } catch {
    fail('GOOGLE_REDIRECT_URI must be a full address such as http://localhost:5173/api/gmail/callback');
  }
  // Google allows plain http only for localhost
  const local = ['localhost', '127.0.0.1'].includes(redirect.hostname);
  if (redirect.protocol !== 'https:' && !(redirect.protocol === 'http:' && local)) {
    fail('GOOGLE_REDIRECT_URI must start with https:// (http:// is only allowed for localhost)');
  }
  if (redirect.pathname !== '/api/gmail/callback') {
    fail('GOOGLE_REDIRECT_URI must end with /api/gmail/callback');
  }
}

// Encrypts the Gmail refresh token before it is saved. It must be exactly 32 random bytes
// written as base64 (44 characters). Losing it means everyone must connect Gmail again
const tokenKeyText = process.env.TOKEN_ENCRYPTION_KEY?.trim() || undefined;
let tokenEncryptionKey;
if (tokenKeyText) {
  const decoded = /^[A-Za-z0-9+/]{43}=$/.test(tokenKeyText) ? Buffer.from(tokenKeyText, 'base64') : null;
  if (decoded?.length !== 32) {
    fail('TOKEN_ENCRYPTION_KEY must be 32 random bytes in base64 (44 characters). See SETUP_GUIDE.md');
  }
  tokenEncryptionKey = decoded;
}
if (googleClientId && !tokenEncryptionKey) {
  fail('TOKEN_ENCRYPTION_KEY is missing. It is required when the Google settings are set');
}
if (tokenKeyText && tokenKeyText === jwtSecret) {
  fail('TOKEN_ENCRYPTION_KEY must be different from JWT_SECRET');
}

// Redis holds the job queue (optional). Without it the app runs and the queue
// endpoints say the queue is not set up. The address may contain a password, so it
// is never printed or sent to the browser
const redisUrlText = process.env.REDIS_URL?.trim() || undefined;
let redisUrl;
if (redisUrlText) {
  let redis;
  try {
    redis = new URL(redisUrlText);
  } catch {
    fail('REDIS_URL must be a full address such as redis://127.0.0.1:6379');
  }
  if (!['redis:', 'rediss:'].includes(redis.protocol)) {
    fail('REDIS_URL must start with redis:// (or rediss:// for a secure connection)');
  }
  if (!redis.hostname || /[<>]/.test(redisUrlText)) {
    fail('REDIS_URL still contains placeholders. Replace them with the real values');
  }
  // The only thing allowed after the port is a database number such as /0
  if (!/^(\/\d{0,2})?$/.test(redis.pathname)) {
    fail('REDIS_URL may end only with a database number such as /0');
  }
  redisUrl = redisUrlText;
}

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port,
  mongoUri,
  jwtSecret,
  suppressionKey,
  groqApiKey,
  groqModel,
  googleClientId,
  googleClientSecret,
  googleRedirectUri,
  tokenEncryptionKey,
  redisUrl,
});
