import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const TIMEOUT_MS = 30_000; // one attempt may take at most this long
const MAX_ATTEMPTS = 3; // the first try plus two retries
const MAX_WAIT_MS = 10_000; // never make the user wait longer than this to retry

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Groq's answer headers tell how much of the limits is left
function readRateLimit(headers) {
  return {
    remainingRequests: headers.get('x-ratelimit-remaining-requests'),
    remainingTokens: headers.get('x-ratelimit-remaining-tokens'),
    resetRequests: headers.get('x-ratelimit-reset-requests'),
    resetTokens: headers.get('x-ratelimit-reset-tokens'),
  };
}

// How long to wait before trying again, or null if waiting is not worth it.
// A "retry-after" of an hour means a daily limit is used up
function waitBeforeRetry(response, attempt) {
  const seconds = Number(response?.headers.get('retry-after'));
  const wanted = seconds > 0 ? seconds * 1000 : 1000 * 2 ** attempt; // 1 s, then 2 s
  return wanted > MAX_WAIT_MS ? null : wanted;
}

// Logs what went wrong without ever logging the prompt or the key
async function logProblem(response) {
  let detail = '';
  try {
    detail = (await response.json())?.error?.message ?? '';
  } catch {
    // The body was not JSON: the status code is enough
  }
  console.error(`[groq] status ${response.status} ${String(detail).slice(0, 300)}`);
}

// Builds the AI client. The pieces are passed in so tests can replace them.
// The default looks up "fetch" at the moment of each call, so a test that
// replaces the global fetch later is still noticed
export function createGroqClient({
  apiKey,
  model,
  fetchFn = (...args) => fetch(...args),
  wait = sleep,
}) {
  const isConfigured = () => Boolean(apiKey);

  // Asks the model for JSON that follows "schema" and returns it parsed.
  // Safe to repeat: asking for a draft changes nothing anywhere
  async function createJsonCompletion({
    system,
    user,
    schemaName,
    schema,
    maxCompletionTokens = 2000,
    temperature = 0.4,
  }) {
    if (!apiKey) {
      throw new AppError(503, 'AI is not set up. Add GROQ_API_KEY to server/.env and restart');
    }

    const body = {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature,
      max_completion_tokens: maxCompletionTokens,
      // strict: the answer always follows the schema (supported by the gpt-oss models)
      response_format: {
        type: 'json_schema',
        json_schema: { name: schemaName, strict: true, schema },
      },
    };
    // Only the gpt-oss models accept these two. Less thinking is enough for writing
    if (model.startsWith('openai/gpt-oss')) {
      body.reasoning_effort = 'low';
      body.include_reasoning = false;
    }

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const isLast = attempt === MAX_ATTEMPTS - 1;
      let response;

      try {
        response = await fetchFn(ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch {
        // No answer at all: a network problem or a timeout
        if (isLast) throw new AppError(502, 'Could not reach the AI service. Try again');
        await wait(waitBeforeRetry(null, attempt));
        continue;
      }

      if (response.ok) return readAnswer(response, model);

      await logProblem(response);

      // 429 means "too many requests", 5xx means a problem on Groq's side
      if (response.status === 429 || response.status >= 500) {
        const delay = waitBeforeRetry(response, attempt);
        if (isLast || delay === null) throw tooBusy(response.status);
        await wait(delay);
        continue;
      }

      throw rejected(response.status);
    }
  }

  return { isConfigured, createJsonCompletion };
}

function tooBusy(status) {
  return status === 429
    ? new AppError(429, 'The AI service is busy or your usage limit is reached. Try again later')
    : new AppError(502, 'The AI service had a problem. Try again');
}

// 4xx answers are our fault, so repeating the request would not help
function rejected(status) {
  if (status === 401 || status === 403) {
    return new AppError(502, 'The AI service rejected the API key. Check GROQ_API_KEY in server/.env');
  }
  if (status === 404) {
    return new AppError(502, 'The AI model was not found. Check GROQ_MODEL in server/.env');
  }
  return new AppError(502, 'The AI service rejected the request');
}

async function readAnswer(response, model) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new AppError(502, 'The AI service sent an answer that could not be read');
  }

  const choice = data?.choices?.[0];
  // "length" means the answer hit the size limit and is cut off
  if (choice?.finish_reason === 'length') {
    throw new AppError(502, 'The AI answer was cut off. Try again');
  }

  let parsed;
  try {
    parsed = JSON.parse(choice?.message?.content);
  } catch {
    throw new AppError(502, 'The AI answer could not be read. Try again');
  }

  return {
    data: parsed,
    model: data.model ?? model,
    usage: data.usage ?? null,
    rateLimit: readRateLimit(response.headers),
  };
}

// The client the app uses, built from server/.env
const client = createGroqClient({ apiKey: env.groqApiKey, model: env.groqModel });

export const isGroqConfigured = client.isConfigured;
export const createJsonCompletion = client.createJsonCompletion;