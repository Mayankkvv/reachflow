import { describe, expect, it, jest } from '@jest/globals';
import { createGroqClient } from '../src/services/groq.service.js';

const KEY = 'test-only-groq-key-not-a-real-key';
const SCHEMA = {
  type: 'object',
  properties: { message: { type: 'string' } },
  required: ['message'],
  additionalProperties: false,
};
const PROMPT = {
  system: 'SYSTEM TEXT',
  user: 'USER TEXT',
  schemaName: 'hello',
  schema: SCHEMA,
};

// A fake answer from Groq
function reply(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

const good = (content = '{"message":"hi"}', finish_reason = 'stop') =>
  reply(
    200,
    { model: 'openai/gpt-oss-120b', choices: [{ finish_reason, message: { content } }], usage: { total_tokens: 9 } },
    { 'x-ratelimit-remaining-requests': '99', 'x-ratelimit-remaining-tokens': '7000' }
  );

// Builds a client whose network and waiting are fake
function setup(responses, model = 'openai/gpt-oss-120b', apiKey = KEY) {
  const fetchFn = jest.fn();
  for (const item of responses) {
    if (item instanceof Error) fetchFn.mockRejectedValueOnce(item);
    else fetchFn.mockResolvedValueOnce(item);
  }
  const wait = jest.fn(async () => {});
  return { client: createGroqClient({ apiKey, model, fetchFn, wait }), fetchFn, wait };
}

describe('Groq client', () => {
  it('sends a strict JSON-schema request and returns the parsed answer', async () => {
    const { client, fetchFn } = setup([good()]);

    const result = await client.createJsonCompletion(PROMPT);

    expect(result.data).toEqual({ message: 'hi' });
    expect(result.usage).toEqual({ total_tokens: 9 });
    expect(result.rateLimit).toMatchObject({ remainingRequests: '99', remainingTokens: '7000' });

    const [url, options] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe(`Bearer ${KEY}`);

    const body = JSON.parse(options.body);
    expect(body.model).toBe('openai/gpt-oss-120b');
    // Instructions and data stay in separate messages
    expect(body.messages).toEqual([
      { role: 'system', content: 'SYSTEM TEXT' },
      { role: 'user', content: 'USER TEXT' },
    ]);
    expect(body.response_format).toEqual({
      type: 'json_schema',
      json_schema: { name: 'hello', strict: true, schema: SCHEMA },
    });
    expect(body.reasoning_effort).toBe('low');
    expect(body.include_reasoning).toBe(false);
    expect(body.max_completion_tokens).toBe(2000);
    expect(body.stream).toBeUndefined();
  });

  it('leaves out the reasoning settings for models that do not accept them', async () => {
    const { client, fetchFn } = setup([good()], 'some-other/model');

    await client.createJsonCompletion(PROMPT);

    const body = JSON.parse(fetchFn.mock.calls[0][1].body);
    expect(body.reasoning_effort).toBeUndefined();
    expect(body.include_reasoning).toBeUndefined();
  });

  it('says AI is not set up when there is no key, and sends nothing', async () => {
    const { client, fetchFn } = setup([], 'openai/gpt-oss-120b', null);

    expect(client.isConfigured()).toBe(false);
    await expect(client.createJsonCompletion(PROMPT)).rejects.toMatchObject({ status: 503 });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('waits as told by retry-after, then succeeds', async () => {
    const { client, fetchFn, wait } = setup([
      reply(429, { error: { message: 'slow down' } }, { 'retry-after': '3' }),
      good(),
    ]);

    const result = await client.createJsonCompletion(PROMPT);

    expect(result.data.message).toBe('hi');
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(3000);
  });

  it('does not wait when the limit will not reset soon (a daily limit)', async () => {
    const { client, fetchFn, wait } = setup([
      reply(429, { error: { message: 'daily limit' } }, { 'retry-after': '3600' }),
    ]);

    await expect(client.createJsonCompletion(PROMPT)).rejects.toMatchObject({ status: 429 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it('retries server problems with growing pauses, then gives up', async () => {
    const down = () => reply(503, { error: { message: 'overloaded' } });
    const { client, fetchFn, wait } = setup([down(), down(), down()]);

    await expect(client.createJsonCompletion(PROMPT)).rejects.toMatchObject({ status: 502 });
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls.map(([ms]) => ms)).toEqual([1000, 2000]);
  });

  it('retries a network failure', async () => {
    const { client, fetchFn } = setup([new TypeError('fetch failed'), good()]);

    const result = await client.createJsonCompletion(PROMPT);

    expect(result.data.message).toBe('hi');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('reports a network failure that never ends, without the key', async () => {
    const { client } = setup([new TypeError('x'), new TypeError('x'), new TypeError('x')]);

    const error = await client.createJsonCompletion(PROMPT).catch((failure) => failure);

    expect(error.status).toBe(502);
    expect(error.message).not.toContain(KEY);
  });

  it('does not retry mistakes on our side, and never repeats the key in the message', async () => {
    const cases = [
      [401, 'API key'],
      [404, 'GROQ_MODEL'],
      [400, 'rejected the request'],
    ];

    for (const [status, text] of cases) {
      const { client, fetchFn } = setup([reply(status, { error: { message: 'no' } })]);
      const error = await client.createJsonCompletion(PROMPT).catch((failure) => failure);

      expect(error.status).toBe(502);
      expect(error.message).toContain(text);
      expect(error.message).not.toContain(KEY);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    }
  });

  it('rejects an answer that was cut off or is not JSON', async () => {
    const cut = setup([good('{"message":"hal', 'length')]);
    await expect(cut.client.createJsonCompletion(PROMPT)).rejects.toMatchObject({ status: 502 });

    const broken = setup([good('not json at all')]);
    await expect(broken.client.createJsonCompletion(PROMPT)).rejects.toMatchObject({ status: 502 });

    const empty = setup([reply(200, { choices: [] })]);
    await expect(empty.client.createJsonCompletion(PROMPT)).rejects.toMatchObject({ status: 502 });
  });

  it('keeps the prompt and the key out of the logs', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { client } = setup([reply(400, { error: { message: 'Generated JSON does not match' } })]);

    await client.createJsonCompletion(PROMPT).catch(() => {});

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('status 400');
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain('USER TEXT');
    expect(logged).not.toContain('SYSTEM TEXT');
    log.mockRestore();
  });
});