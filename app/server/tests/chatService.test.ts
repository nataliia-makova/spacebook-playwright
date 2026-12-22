import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChatService } from '../services/ChatService.js';
import { config } from '../config.js';
import { migrate, openDatabase } from '../db.js';
import { seed } from '../seed.js';
import type { ChatRequest } from '../../shared/contracts.js';

test('chat service preserves generation behavior and keeps telemetry in its internal result', async context => {
  const settings = { ...config.ai };
  const db = openDatabase(':memory:');
  migrate(db);
  seed(db);
  const service = new ChatService(db);
  context.after(() => {
    Object.assign(config.ai, settings);
    db.close();
  });
  const input: ChatRequest = {
    message: 'What is the hourly price?',
    history: [{ role: 'user', content: 'Find a space for two people.' }]
  };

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
      const result = await service.respond(input);
      assert.deepEqual(result, { answer: 'See the catalogue for hourly prices.', telemetry: { model } });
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
    const result = await service.respond(input);
    assert.deepEqual(result, {
      answer: 'Here are the available prices.',
      telemetry: {
        model: 'gpt-6-luna',
        promptTokens: 1000,
        completionTokens: 200,
        totalTokens: 1200,
        cachedInputTokens: 400,
        estimatedCostUsd: 0.000164
      }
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
    const result = await service.respond(input);
    assert.deepEqual(result, {
      answer: 'A valid answer.',
      telemetry: {
        model: 'unlisted-model',
        promptTokens: 10, completionTokens: 5
      }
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
    const result = await service.respond(input);
    assert.deepEqual(result, {
      answer: 'Custom model answer.',
      telemetry: {
        model: 'custom-model',
        promptTokens: 10, completionTokens: 5, totalTokens: 15, cachedInputTokens: 4
      }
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
    const result = await service.respond(input);
    assert.deepEqual(result, {
      answer: 'Custom model answer.',
      telemetry: {
        model: 'custom-model',
        promptTokens: 10, completionTokens: 5, totalTokens: 15, cachedInputTokens: 4,
        estimatedCostUsd: 0.000029
      }
    });
  });
});
