import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

export function resolveDatabasePath(value = './app/data/spacebook.sqlite'): string {
  const resolved = path.resolve(value);
  // Keep the existing root .env unchanged when moving its default database.
  return resolved === path.resolve('./data/spacebook.sqlite')
    ? path.resolve('./app/data/spacebook.sqlite') : resolved;
}

// SpaceBook is a local application under test. A single SQLite file is shared by
// manual exploration and Playwright; legacy test/production settings are retained
// for backend isolation and safety checks.
const ai = z.object({
  apiKey: z.string().trim().default(''),
  model: z.string().trim().min(1).default('gpt-6-luna'),
  temperature: z.coerce.number().min(0).max(2).default(0.2),
  maxTokens: z.coerce.number().int().positive().default(800),
  timeoutMs: z.coerce.number().int().positive().max(2147483647).default(30000)
}).parse({
  apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL,
  temperature: process.env.AI_TEMPERATURE, maxTokens: process.env.AI_MAX_TOKENS,
  timeoutMs: process.env.AI_TIMEOUT_MS
});
export const config = {
  ai,
  mode: process.env.APP_ENV || 'local',
  dbPath: resolveDatabasePath(process.env.DB_PATH || undefined),
  port: Number(process.env.PORT || '3001'),
  origin: (process.env.APP_ORIGIN || 'http://127.0.0.1:3001').replace(/\/$/, '')
};
if (!['local', 'development', 'test', 'production'].includes(config.mode)) throw new Error('APP_ENV must be local, development, test, or production.');
if (config.mode === 'production' && !process.env.APP_ORIGIN) throw new Error('Production requires APP_ORIGIN.');
if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error('Invalid PORT.');
