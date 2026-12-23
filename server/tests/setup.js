import { Draft } from '../src/models/Draft.js';
import { Message } from '../src/models/Message.js';
import { Reply } from '../src/models/Reply.js';
import { Schedule } from '../src/models/Schedule.js';
import { SendSettings } from '../src/models/SendSettings.js';

// Fake settings for tests only. Tests never read your real .env
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reachflow-test';
process.env.JWT_SECRET = 'test-only-secret-that-is-longer-than-32-characters';
process.env.SUPPRESSION_KEY = 'test-only-suppression-key-that-is-long-enough';
// A fake key. Tests replace fetch, so nothing is ever sent to Groq
process.env.GROQ_API_KEY = 'test-only-groq-key-not-a-real-key';

// Fake Google settings. Tests replace fetch, so nothing is ever sent to Google
process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-only-google-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5173/api/gmail/callback';
// 32 bytes in base64, for tests only
process.env.TOKEN_ENCRYPTION_KEY = 'dGVzdC1vbmx5LWtleS10aGlydHktdHdvLWJ5dGVzISE=';

// Tests never use a real database. Deleting a campaign or contact also deletes
// its drafts, so by default that call does nothing. tests/draft.test.js
// replaces it with a spy to check that it really happens
Draft.deleteMany = async () => ({ deletedCount: 0 });
Message.deleteMany = async () => ({ deletedCount: 0 });
Schedule.deleteMany = async () => ({ deletedCount: 0 });
Reply.deleteMany = async () => ({ deletedCount: 0 });

// Sending hours and the daily limit read three more collections. By default the tests see settings
// that never get in the way (every day, all day, limit 50) and nothing sent yet, so no test depends
// on the real clock. tests/sendSettings.test.js and the limit tests in send/schedule replace these
SendSettings.findOne = async () => ({
  timeZone: 'UTC',
  days: [0, 1, 2, 3, 4, 5, 6],
  startTime: '00:00',
  endTime: '24:00',
  dailyLimit: 50,
  minGapMinutes: 0,
});
Message.countDocuments = async () => 0;
Schedule.countDocuments = async () => 0;
