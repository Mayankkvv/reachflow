// Fake settings for tests only. Tests never read your real .env
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reachflow-test';
process.env.JWT_SECRET = 'test-only-secret-that-is-longer-than-32-characters';
process.env.SUPPRESSION_KEY = 'test-only-suppression-key-that-is-long-enough';