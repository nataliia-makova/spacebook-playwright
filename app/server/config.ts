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
const optionalPrice = z.preprocess(
  value => value === undefined || (typeof value === 'string' && value.trim() === '') ? undefined : value,
  z.coerce.number().finite().nonnegative().optional()
);
const ai = z.object({
  apiKey: z.string().trim().default(''),
  model: z.string().trim().min(1).default('gpt-6-luna'),
  temperature: z.coerce.number().min(0).max(2).default(0.2),
  maxTokens: z.coerce.number().int().positive().default(800),
  timeoutMs: z.coerce.number().int().positive().max(2147483647).default(30000),
  inputPricePerMillion: optionalPrice,
  cachedInputPricePerMillion: optionalPrice,
  outputPricePerMillion: optionalPrice
}).superRefine((value, context) => {
  if ((value.inputPricePerMillion === undefined) !== (value.outputPricePerMillion === undefined)) {
    context.addIssue({
      code: 'custom',
      message: 'Configure both OPENAI_INPUT_PRICE_PER_1M_TOKENS and OPENAI_OUTPUT_PRICE_PER_1M_TOKENS.'
    });
  }
  if (value.cachedInputPricePerMillion !== undefined && value.inputPricePerMillion === undefined) {
    context.addIssue({
      code: 'custom',
      message: 'Configure cached-input pricing together with input and output pricing.'
    });
  }
}).parse({
  apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL,
  temperature: process.env.AI_TEMPERATURE, maxTokens: process.env.AI_MAX_TOKENS,
  timeoutMs: process.env.AI_TIMEOUT_MS,
  inputPricePerMillion: process.env.OPENAI_INPUT_PRICE_PER_1M_TOKENS,
  cachedInputPricePerMillion: process.env.OPENAI_CACHED_INPUT_PRICE_PER_1M_TOKENS,
  outputPricePerMillion: process.env.OPENAI_OUTPUT_PRICE_PER_1M_TOKENS
});

type TokenPricing = {
  inputPerMillion: number;
  cachedInputPerMillion?: number;
  outputPerMillion: number;
};

// Standard Chat Completions rates per 1M tokens; see https://developers.openai.com/api/docs/pricing.
const verifiedTokenPricing: Record<string, TokenPricing> = {
  'gpt-6-luna': { inputPerMillion: 0.1, cachedInputPerMillion: 0.01, outputPerMillion: 0.5 },
  'gpt-5.4-mini': { inputPerMillion: 0.75, cachedInputPerMillion: 0.075, outputPerMillion: 4.5 }
};

export function chatTokenPricing(model: string): TokenPricing | undefined {
  if (model === ai.model && ai.inputPricePerMillion !== undefined && ai.outputPricePerMillion !== undefined) {
    return {
      inputPerMillion: ai.inputPricePerMillion,
      ...(ai.cachedInputPricePerMillion === undefined ? {} : { cachedInputPerMillion: ai.cachedInputPricePerMillion }),
      outputPerMillion: ai.outputPricePerMillion
    };
  }
  return verifiedTokenPricing[model];
}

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
