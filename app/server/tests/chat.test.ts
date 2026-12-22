import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.js';
import { config } from '../config.js';
import { migrate, openDatabase } from '../db.js';
import { seed } from '../seed.js';
import { chatFailures, chatResponseSchema, type ChatRequest } from '../../shared/contracts.js';

test('chat exposes only answers and safe, actionable failures over HTTP', async context => {
  const settings = { ...config.ai };
  const nativeFetch = globalThis.fetch;
  const db = openDatabase(':memory:');
  migrate(db);
  seed(db);
  const server = createApp(db).listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const endpoint = `http://127.0.0.1:${address.port}/api/chat`;
  context.after(async () => {
    Object.assign(config.ai, settings);
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    db.close();
  });

  const input: ChatRequest = {
    message: 'What is the hourly price?',
    history: [{ role: 'user', content: 'Find a space for two people.' }]
  };
  const send = (body: unknown = input, origin = config.origin) => nativeFetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body)
  });
  const scenarios: Array<{
    name: string;
    reason: keyof typeof chatFailures;
    response?: () => Response;
    noKey?: boolean;
    timeout?: boolean;
  }> = [
    { name: 'missing key', reason: 'notConfigured', noKey: true },
    { name: 'rejected credentials', reason: 'invalidKey', response: () => Response.json({ error: { message: 'private upstream credentials' } }, { status: 401 }) },
    { name: 'provider rejection', reason: 'providerRejected', response: () => Response.json({ error: { message: 'private upstream details' } }, { status: 500 }) },
    { name: 'rate limit', reason: 'rateLimited', response: () => Response.json({ error: { code: 'rate_limit_exceeded' } }, { status: 429 }) },
    { name: 'exhausted API credits', reason: 'quotaExceeded', response: () => Response.json({ error: { code: 'insufficient_quota', message: 'private billing details' } }, { status: 429 }) },
    { name: 'non-JSON rate limit', reason: 'rateLimited', response: () => new Response('Too many requests', { status: 429 }) },
    { name: 'connection failure', reason: 'connection' },
    { name: 'request timeout', reason: 'timeout', timeout: true },
    { name: 'invalid JSON', reason: 'invalidResponse', response: () => new Response('<html>upstream failure</html>') },
    { name: 'missing choices', reason: 'invalidResponse', response: () => Response.json({}) },
    { name: 'empty answer', reason: 'invalidResponse', response: () => Response.json({ choices: [{ message: { content: ' ' } }] }) },
    { name: 'oversized answer', reason: 'invalidResponse', response: () => Response.json({ choices: [{ message: { content: 'x'.repeat(4001) } }] }) }
  ];

  for (const scenario of scenarios) {
    await context.test(scenario.name, async subtest => {
      config.ai.apiKey = scenario.noKey ? '' : 'synthetic-provider-key';
      config.ai.timeoutMs = scenario.timeout ? 20 : 1000;
      const provider = subtest.mock.method(globalThis, 'fetch', async (_url: unknown, options?: RequestInit) => {
        if (scenario.timeout) {
          return await new Promise<Response>((_resolve, reject) => {
            options!.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
          });
        }
        if (scenario.response) return scenario.response();
        throw new TypeError('private connection diagnostics');
      });
      const response = await send();
      const expected = chatFailures[scenario.reason];
      assert.equal(response.status, expected.status);
      assert.deepEqual(await response.json(), { error: { code: expected.code, message: expected.message } });
      assert.equal(provider.mock.callCount(), scenario.noKey ? 0 : 1);
    });
  }

  await context.test('success returns exactly answer even when the provider supplies telemetry and private fields', async subtest => {
    config.ai.apiKey = 'synthetic-provider-key';
    const provider = subtest.mock.method(globalThis, 'fetch', async () => Response.json({
      model: 'gpt-6-luna',
      choices: [{ message: { content: '  Here are the available prices.  ' } }],
      usage: {
        prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200,
        prompt_tokens_details: { cached_tokens: 400 }
      },
      private_provider_field: 'must not be returned'
    }));
    const response = await send();
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body, { answer: 'Here are the available prices.' });
    assert.deepEqual(Object.keys(body), ['answer']);
    assert.equal(provider.mock.callCount(), 1);
  });

  await context.test('the public schema rejects internal metadata', () => {
    assert.equal(chatResponseSchema.safeParse({ answer: 'Public answer.' }).success, true);
    for (const field of ['model', 'promptTokens', 'completionTokens', 'totalTokens', 'cachedInputTokens', 'estimatedCostUsd', 'telemetry']) {
      assert.equal(chatResponseSchema.safeParse({ answer: 'Public answer.', [field]: 1 }).success, false);
    }
  });

  await context.test('invalid requests and foreign origins never call the provider', async subtest => {
    const provider = subtest.mock.method(globalThis, 'fetch', () => { throw new Error('Provider must not be called'); });
    assert.equal((await send({ message: '', history: [] })).status, 400);
    assert.equal((await send(input, 'https://foreign.example')).status, 403);
    assert.equal(provider.mock.callCount(), 0);
  });
});
