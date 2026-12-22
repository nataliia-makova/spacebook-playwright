import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.js';
import { config } from '../config.js';
import { migrate, openDatabase } from '../db.js';
import { seed } from '../seed.js';
import { chatFailures, type ChatRequest } from '../../shared/contracts.js';

test('chat reports safe, actionable provider failures over HTTP', async context => {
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

  for (const model of ['gpt-6-luna', 'gpt-5.4-mini']) {
    await context.test(`valid ${model} replies preserve request settings and conversation`, async subtest => {
      config.ai.apiKey = 'synthetic-provider-key';
      config.ai.model = model;
      subtest.mock.method(globalThis, 'fetch', async (url: unknown, options?: RequestInit) => {
        assert.equal(url, 'https://api.openai.com/v1/chat/completions');
        assert.equal(options?.method, 'POST');
        assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer synthetic-provider-key');
        const payload = JSON.parse(String(options?.body));
        assert.equal(payload.model, config.ai.model);
        assert.equal(payload.max_completion_tokens, config.ai.maxTokens);
        assert.equal(payload.max_tokens, undefined);
        assert.equal(payload.temperature, config.ai.temperature);
        assert.equal(payload.reasoning_effort, model === 'gpt-6-luna' ? 'none' : undefined);
        assert.equal(payload.stream, false);
        assert.equal(payload.store, false);
        assert.equal(payload.messages[0].role, 'system');
        assert.deepEqual(payload.messages.slice(1), [...input.history, { role: 'user', content: input.message }]);
        return Response.json({ choices: [{ message: { content: '  See the catalogue for hourly prices.  ' } }] });
      });
      const response = await send();
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { answer: 'See the catalogue for hourly prices.', model });
    });
  }

  await context.test('returns provider usage, cached tokens and the configured model cost estimate', async subtest => {
    config.ai.apiKey = 'synthetic-provider-key';
    config.ai.model = 'gpt-6-luna';
    subtest.mock.method(globalThis, 'fetch', async () => Response.json({
      model: 'gpt-6-luna',
      choices: [{ message: { content: 'Here are the available prices.' } }],
      usage: {
        prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200,
        prompt_tokens_details: { cached_tokens: 400 }
      }
    }));
    const response = await send();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      answer: 'Here are the available prices.',
      model: 'gpt-6-luna',
      promptTokens: 1000,
      completionTokens: 200,
      totalTokens: 1200,
      cachedInputTokens: 400,
      estimatedCostUsd: 0.000164
    });
  });

  await context.test('omits unavailable usage and unknown-model pricing without changing the answer', async subtest => {
    config.ai.apiKey = 'synthetic-provider-key';
    config.ai.model = 'unlisted-model';
    subtest.mock.method(globalThis, 'fetch', async () => Response.json({
      model: 'unlisted-model',
      choices: [{ message: { content: 'A valid answer.' } }],
      usage: {
        prompt_tokens: 10, completion_tokens: 5, total_tokens: 'unavailable',
        prompt_tokens_details: { cached_tokens: 12 }
      },
      private_provider_field: 'must not be returned'
    }));
    const response = await send();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      answer: 'A valid answer.', model: 'unlisted-model',
      promptTokens: 10, completionTokens: 5
    });
  });

  await context.test('supports configured prices and omits cost when cached pricing is incomplete', async subtest => {
    config.ai.apiKey = 'synthetic-provider-key';
    config.ai.model = 'custom-model';
    config.ai.inputPricePerMillion = 2;
    config.ai.outputPricePerMillion = 3;
    config.ai.cachedInputPricePerMillion = undefined;
    subtest.mock.method(globalThis, 'fetch', async () => Response.json({
      model: 'custom-model',
      choices: [{ message: { content: 'Custom model answer.' } }],
      usage: {
        prompt_tokens: 10, completion_tokens: 5, total_tokens: 15,
        prompt_tokens_details: { cached_tokens: 4 }
      }
    }));
    const response = await send();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      answer: 'Custom model answer.', model: 'custom-model',
      promptTokens: 10, completionTokens: 5, totalTokens: 15, cachedInputTokens: 4
    });
  });

  await context.test('uses configured cached-input rates when available', async subtest => {
    config.ai.apiKey = 'synthetic-provider-key';
    config.ai.model = 'custom-model';
    config.ai.inputPricePerMillion = 2;
    config.ai.cachedInputPricePerMillion = 0.5;
    config.ai.outputPricePerMillion = 3;
    subtest.mock.method(globalThis, 'fetch', async () => Response.json({
      model: 'custom-model',
      choices: [{ message: { content: 'Custom model answer.' } }],
      usage: {
        prompt_tokens: 10, completion_tokens: 5, total_tokens: 15,
        prompt_tokens_details: { cached_tokens: 4 }
      }
    }));
    const response = await send();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      answer: 'Custom model answer.', model: 'custom-model',
      promptTokens: 10, completionTokens: 5, totalTokens: 15, cachedInputTokens: 4,
      estimatedCostUsd: 0.000029
    });
  });

  await context.test('invalid requests and foreign origins never call the provider', async subtest => {
    const provider = subtest.mock.method(globalThis, 'fetch', () => { throw new Error('Provider must not be called'); });
    assert.equal((await send({ message: '', history: [] })).status, 400);
    assert.equal((await send(input, 'https://foreign.example')).status, 403);
    assert.equal(provider.mock.callCount(), 0);
  });
});
