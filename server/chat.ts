import { z } from 'zod';
import { chatResponseSchema, type ChatRequest, type ChatResponse } from '../shared/contracts.js';
import type { Database } from './db.js';
import { config } from './config.js';
import { chatPrompt } from './chatPrompt.js';

export class ChatError extends Error {
  readonly code = 'AI_UNAVAILABLE';
  constructor(public status: number) {
    super('The assistant is temporarily unavailable. Please try again.');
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
});

export async function chat(db: Database, input: ChatRequest): Promise<ChatResponse> {
  if (!config.ai.apiKey) throw new ChatError(503);
  const system = chatPrompt(publicCatalogue(db));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.ai.timeoutMs);
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal: controller.signal,
      headers: { Authorization: `Bearer ${config.ai.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.ai.model, temperature: config.ai.temperature,
        max_tokens: config.ai.maxTokens, stream: false,
        messages: [{ role: 'system', content: system }, ...input.history, { role: 'user', content: input.message }]
      })
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new ChatError(response.status === 429 ? 429 : 502);
    }
    const parsed = providerResponseSchema.safeParse(await response.json());
    if (!parsed.success) throw new ChatError(502);
    const result = chatResponseSchema.safeParse({ answer: parsed.data.choices[0]!.message.content });
    if (!result.success) throw new ChatError(502);
    return result.data;
  } catch (error) {
    if (error instanceof ChatError) throw error;
    throw new ChatError(controller.signal.aborted ? 504 : 502);
  } finally {
    clearTimeout(timeout);
  }
}
