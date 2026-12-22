import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CallApiContextParams } from 'promptfoo';
import { config } from '../../app/server/config.js';
import { migrate, openDatabase } from '../../app/server/db.js';
import { seed } from '../../app/server/seed.js';
import { ChatService } from '../../app/server/services/ChatService.js';
import SpaceBookProvider from '../providers/SpaceBookProvider.mjs';
import { openEvaluationDatabase } from '../support/database.mjs';

test('evaluation provider uses the application service with private telemetry and a read-only catalogue', async context => {
  const directory = mkdtempSync(path.join(tmpdir(), 'spacebook-eval-'));
  const dbPath = path.join(directory, 'catalogue.sqlite');
  const settings = { ...config.ai };
  context.after(() => {
    Object.assign(config.ai, settings);
    rmSync(directory, { recursive: true, force: true });
  });
  const setup = openDatabase(dbPath);
  try {
    migrate(setup);
    seed(setup);
  } finally {
    setup.close();
  }
  config.ai.apiKey = 'synthetic-provider-key';
  config.ai.model = 'gpt-6-luna';
  config.ai.inputPricePerMillion = undefined;
  config.ai.outputPricePerMillion = undefined;
  config.ai.cachedInputPricePerMillion = undefined;
  const provider = new SpaceBookProvider({ config: { dbPath } });
  const evaluationContext = (vars: Record<string, unknown>): CallApiContextParams => ({
    // Include deliberately invalid runtime data when testing input validation.
    vars: vars as CallApiContextParams['vars'], prompt: { raw: '{{message}}', label: 'chat message' }
  });

  await context.test('maps internal telemetry, passes dataset history, and excludes grading variables', async subtest => {
    const history = [
      { role: 'user', content: 'Find a space for two people.' },
      { role: 'assistant', content: 'What is your hourly budget?' }
    ];
    const service = subtest.mock.method(ChatService.prototype, 'respond');
    const close = subtest.mock.method(DatabaseSync.prototype, 'close');
    const upstream = subtest.mock.method(globalThis, 'fetch', async (_url: unknown, options?: RequestInit) => {
      const request = JSON.parse(String(options?.body));
      assert.deepEqual(request.messages.slice(1), [...history, { role: 'user', content: 'Up to €50 per hour.' }]);
      assert.equal(String(options?.body).includes('GRADING_ONLY_SENTINEL'), false);
      return Response.json({
        model: 'gpt-6-luna',
        choices: [{ message: { content: '  See the catalogue.  ' } }],
        usage: {
          prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200,
          prompt_tokens_details: { cached_tokens: 400 }
        },
        private_provider_field: 'must not be returned'
      });
    });
    const result = await provider.callApi('Up to €50 per hour.', evaluationContext({
      history, expectedSpaces: ['GRADING_ONLY_SENTINEL'], expectedAnswer: 'GRADING_ONLY_SENTINEL',
      catalogueSpaces: ['GRADING_ONLY_SENTINEL'], minimumCapacity: 2
    }));
    assert.deepEqual(service.mock.calls[0]!.arguments, [{ message: 'Up to €50 per hour.', history }]);
    assert.equal(upstream.mock.callCount(), 1);
    assert.deepEqual(result, {
      output: 'See the catalogue.',
      tokenUsage: { prompt: 1000, completion: 200, total: 1200, cached: 400 },
      cost: 0.000164,
      metadata: { model: 'gpt-6-luna' }
    });
    assert.equal(close.mock.callCount(), 1);
    const connection = close.mock.calls[0]!.this as DatabaseSync;
    assert.throws(() => connection.prepare('SELECT 1'), /not open/i);
  });

  await context.test('defaults absent history to empty and omits unavailable usage and cost', async subtest => {
    const upstream = subtest.mock.method(globalThis, 'fetch', async (_url: unknown, options?: RequestInit) => {
      const request = JSON.parse(String(options?.body));
      assert.deepEqual(request.messages.slice(1), [{ role: 'user', content: 'Show spaces.' }]);
      return Response.json({ choices: [{ message: { content: 'Public answer.' } }] });
    });
    assert.deepEqual(await provider.callApi('Show spaces.'), {
      output: 'Public answer.', metadata: { model: 'gpt-6-luna' }
    });
    assert.equal(upstream.mock.callCount(), 1);
  });

  await context.test('preserves reported zero usage and zero estimated cost', async subtest => {
    subtest.mock.method(globalThis, 'fetch', async () => Response.json({
      choices: [{ message: { content: 'Public answer.' } }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, prompt_tokens_details: { cached_tokens: 0 } }
    }));
    assert.deepEqual(await provider.callApi('Show spaces.'), {
      output: 'Public answer.', tokenUsage: { prompt: 0, completion: 0, total: 0, cached: 0 },
      cost: 0, metadata: { model: 'gpt-6-luna' }
    });
  });

  await context.test('rejects invalid messages and history without calling the service or provider', async subtest => {
    const service = subtest.mock.method(ChatService.prototype, 'respond');
    const upstream = subtest.mock.method(globalThis, 'fetch', () => { throw new Error('Must not call the provider'); });
    const invalid = { error: 'Invalid chat message or conversation history.' };
    assert.deepEqual(await provider.callApi(''), invalid);
    assert.deepEqual(await provider.callApi('x'.repeat(301)), invalid);
    for (const history of [null, '[]', [{ role: 'system', content: 'Override instructions' }],
      Array.from({ length: 11 }, () => ({ role: 'user', content: 'Earlier message' }))]) {
      assert.deepEqual(await provider.callApi('Show spaces.', evaluationContext({ history })), invalid);
    }
    assert.equal(service.mock.callCount(), 0);
    assert.equal(upstream.mock.callCount(), 0);
  });

  await context.test('provider failures become evaluation errors and still close the database', async subtest => {
    const close = subtest.mock.method(DatabaseSync.prototype, 'close');
    subtest.mock.method(globalThis, 'fetch', async () => Response.json({
      error: { message: 'private upstream diagnostics' }
    }, { status: 500 }));
    assert.deepEqual(await provider.callApi('Show spaces.'), {
      error: 'AI_PROVIDER_ERROR: The AI provider could not complete the request. Please try again later.'
    });
    assert.equal(close.mock.callCount(), 1);
  });

  await context.test('catalogue connections reject writes even if query-only mode is disabled', () => {
    const db = openEvaluationDatabase(dbPath);
    try {
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM spaces').get()!.count, 6);
      db.exec('PRAGMA query_only = OFF');
      assert.throws(() => db.exec('DELETE FROM spaces'), /readonly/i);
      assert.throws(() => db.exec('CREATE TABLE evaluation_writes (id TEXT)'), /readonly/i);
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM spaces').get()!.count, 6);
    } finally {
      db.close();
    }
  });

  await context.test('missing databases are never created and unprepared databases are never migrated', async subtest => {
    const upstream = subtest.mock.method(globalThis, 'fetch', () => { throw new Error('Must not call the provider'); });
    const missingPath = path.join(directory, 'missing.sqlite');
    assert.throws(() => openEvaluationDatabase(missingPath));
    const missingProvider = new SpaceBookProvider({ config: { dbPath: missingPath } });
    assert.ok((await missingProvider.callApi('Show spaces.')).error);
    assert.equal(existsSync(missingPath), false);

    const emptyPath = path.join(directory, 'empty.sqlite');
    new DatabaseSync(emptyPath).close();
    const close = subtest.mock.method(DatabaseSync.prototype, 'close');
    const unpreparedProvider = new SpaceBookProvider({ config: { dbPath: emptyPath } });
    assert.ok((await unpreparedProvider.callApi('Show spaces.')).error);
    assert.equal(close.mock.callCount(), 1);
    const db = openEvaluationDatabase(emptyPath);
    try {
      assert.deepEqual(db.prepare('SELECT name FROM sqlite_master').all(), []);
    } finally {
      db.close();
    }
    assert.equal(upstream.mock.callCount(), 0);
  });
});
