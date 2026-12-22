import { z } from 'zod';
import { chatFailures, chatResponseSchema, type ChatRequest } from '../../shared/contracts.js';
import type { Database } from '../db.js';
import { chatTokenPricing, config } from '../config.js';
import { chatPrompt } from '../chatPrompt.js';

export class ChatError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(reason: keyof typeof chatFailures) {
    const failure = chatFailures[reason];
    super(failure.message);
    this.code = failure.code;
    this.status = failure.status;
  }
}

// Explicit public projection only: no booking/user/session queries or write operations.
function publicCatalogue(db: Database) {
  const rows = db.prepare(`SELECT id, name, type, capacity, hourly_rate,
    equipment_json, opening_hours_json FROM spaces ORDER BY name COLLATE NOCASE,id`).all();
  return rows.map(row => ({
    id: row.id, name: row.name, type: row.type, capacity: row.capacity,
    hourlyPriceEUR: Number(row.hourly_rate) / 100,
    equipment: JSON.parse(String(row.equipment_json)) as unknown,
    openingHours: JSON.parse(String(row.opening_hours_json)) as unknown,
    url: `/spaces/${String(row.id)}`
  }));
}

const providerResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().trim().min(1) }) })).min(1)
}).passthrough();
const providerErrorSchema = z.object({ error: z.object({ code: z.string().nullish() }) });
const providerModelSchema = z.string().trim().min(1).max(200);
const tokenCountSchema = z.number().int().nonnegative();
const providerUsageSchema = z.object({}).passthrough();

// Internal service contract. Only the answer is projected into the public HTTP response.
const chatResultSchema = z.object({
  answer: chatResponseSchema.shape.answer,
  telemetry: z.object({
    model: providerModelSchema,
    promptTokens: tokenCountSchema.optional(),
    completionTokens: tokenCountSchema.optional(),
    totalTokens: tokenCountSchema.optional(),
    cachedInputTokens: tokenCountSchema.optional(),
    estimatedCostUsd: z.number().finite().nonnegative().optional()
  }).strict()
}).strict();
export type ChatResult = z.infer<typeof chatResultSchema>;

function providerTokenCount(usage: Record<string, unknown>, key: string): number | undefined {
  const parsed = tokenCountSchema.safeParse(usage[key]);
  return parsed.success ? parsed.data : undefined;
}

function chatTelemetry(response: z.infer<typeof providerResponseSchema>): ChatResult['telemetry'] {
  const parsedModel = providerModelSchema.safeParse(response.model);
  const model = parsedModel.success ? parsedModel.data : config.ai.model;
  const usageResult = providerUsageSchema.safeParse(response.usage);
  const usage = usageResult.success ? usageResult.data : undefined;
  if (!usage) return { model };

  const promptTokens = providerTokenCount(usage, 'prompt_tokens');
  const completionTokens = providerTokenCount(usage, 'completion_tokens');
  const totalTokens = providerTokenCount(usage, 'total_tokens');
  const detailsResult = providerUsageSchema.safeParse(usage.prompt_tokens_details);
  const details = detailsResult.success ? detailsResult.data : undefined;
  const cachedCountPresent = !!details && Object.hasOwn(details, 'cached_tokens');
  const rawCachedInputTokens = details ? providerTokenCount(details, 'cached_tokens') : undefined;
  const cachedInputTokens = promptTokens !== undefined && rawCachedInputTokens !== undefined &&
    rawCachedInputTokens <= promptTokens ? rawCachedInputTokens : undefined;

  const telemetry: ChatResult['telemetry'] = { model };
  if (promptTokens !== undefined) telemetry.promptTokens = promptTokens;
  if (completionTokens !== undefined) telemetry.completionTokens = completionTokens;
  if (totalTokens !== undefined) telemetry.totalTokens = totalTokens;
  if (cachedInputTokens !== undefined) telemetry.cachedInputTokens = cachedInputTokens;

  const pricing = chatTokenPricing(model);
  const cacheUsageIsValid = !cachedCountPresent ||
    (cachedInputTokens !== undefined && cachedInputTokens <= (promptTokens ?? -1));
  if (pricing && promptTokens !== undefined && completionTokens !== undefined && cacheUsageIsValid &&
      (cachedInputTokens === undefined || cachedInputTokens === 0 || pricing.cachedInputPerMillion !== undefined)) {
    const uncachedInputTokens = promptTokens - (cachedInputTokens ?? 0);
    telemetry.estimatedCostUsd = (
      uncachedInputTokens * pricing.inputPerMillion +
      (cachedInputTokens ?? 0) * (pricing.cachedInputPerMillion ?? pricing.inputPerMillion) +
      completionTokens * pricing.outputPerMillion
    ) / 1_000_000;
  }
  return telemetry;
}

export class ChatService {
  constructor(private readonly db: Database) {}

  async respond(input: ChatRequest): Promise<ChatResult> {
    if (!config.ai.apiKey) throw new ChatError('notConfigured');
    const system = chatPrompt(publicCatalogue(this.db));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.ai.timeoutMs);
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', signal: controller.signal,
        headers: { Authorization: `Bearer ${config.ai.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.ai.model, temperature: config.ai.temperature,
          // Luna defaults to medium reasoning, which rejects custom temperature
          // and can consume this chat's short token budget before a visible answer.
          ...(config.ai.model === 'gpt-6-luna' ? { reasoning_effort: 'none' } : {}),
          max_completion_tokens: config.ai.maxTokens, stream: false, store: false,
          messages: [{ role: 'system', content: system }, ...input.history, { role: 'user', content: input.message }]
        })
      });
      if (!response.ok) {
        if (response.status === 429) {
          // OpenAI uses 429 for both throttling and exhausted API credits.
          // Inspect only the error code; never forward upstream messages.
          let body: unknown;
          try { body = await response.json(); }
          catch (error) { if (controller.signal.aborted) throw error; }
          const parsed = providerErrorSchema.safeParse(body);
          throw new ChatError(parsed.success && parsed.data.error.code === 'insufficient_quota' ? 'quotaExceeded' : 'rateLimited');
        }
        await response.body?.cancel();
        throw new ChatError(response.status === 401 ? 'invalidKey' : 'providerRejected');
      }
      let body: unknown;
      try { body = await response.json(); }
      catch (error) {
        if (error instanceof SyntaxError) throw new ChatError('invalidResponse');
        throw error;
      }
      const parsed = providerResponseSchema.safeParse(body);
      if (!parsed.success) throw new ChatError('invalidResponse');
      const result = chatResultSchema.safeParse({
        answer: parsed.data.choices[0]!.message.content,
        telemetry: chatTelemetry(parsed.data)
      });
      if (!result.success) throw new ChatError('invalidResponse');
      return result.data;
    } catch (error) {
      if (error instanceof ChatError) throw error;
      throw new ChatError(controller.signal.aborted ? 'timeout' : 'connection');
    } finally {
      clearTimeout(timeout);
    }
  }
}
