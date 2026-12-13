import { Draft } from '../src/models/Draft.js';

// Fake settings for tests only. Tests never read your real .env
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reachflow-test';
process.env.JWT_SECRET = 'test-only-secret-that-is-longer-than-32-characters';
process.env.SUPPRESSION_KEY = 'test-only-suppression-key-that-is-long-enough';
// A fake key. Tests replace fetch, so nothing is ever sent to Groq
process.env.GROQ_API_KEY = 'test-only-groq-key-not-a-real-key';

// Tests never use a real database. Deleting a campaign or contact also deletes
// its drafts, so by default that call does nothing. tests/draft.test.js
// replaces it with a spy to check that it really happens
Draft.deleteMany = async () => ({ deletedCount: 0 });