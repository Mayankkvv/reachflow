// Checks that the AI connection works. Run it with: npm run ai:check
// It sends one tiny request and prints only safe information (never the key)
import { env } from '../src/config/env.js';
import { createJsonCompletion, isGroqConfigured } from '../src/services/groq.service.js';

console.log(`Model: ${env.groqModel}`);
console.log(`API key set: ${isGroqConfigured() ? 'yes' : 'no'}`);

if (!isGroqConfigured()) {
  console.error('Add GROQ_API_KEY to server/.env, then run this again.');
  process.exit(1);
}

const started = Date.now();

try {
  const result = await createJsonCompletion({
    system: 'You are a connection test. Reply only with JSON that follows the schema.',
    user: 'Write one short, friendly sentence that says hello.',
    schemaName: 'connection_check',
    schema: {
      type: 'object',
      properties: { message: { type: 'string' } },
      required: ['message'],
      additionalProperties: false,
    },
    maxCompletionTokens: 500,
  });

  console.log(`Answered in ${Date.now() - started} ms`);
  console.log('Answer:', JSON.stringify(result.data));
  console.log('Model used:', result.model);
  console.log('Tokens used:', JSON.stringify(result.usage));
  console.log('Limits left:', JSON.stringify(result.rateLimit));
  console.log('OK: the AI connection works.');
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  process.exit(1);
}