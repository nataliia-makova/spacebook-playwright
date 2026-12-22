import type { ApiProvider, CallApiContextParams, ProviderOptions, ProviderResponse } from 'promptfoo';
import { chatRequestSchema } from '../../app/shared/contracts.js';
import { ChatError, ChatService } from '../../app/server/services/ChatService.js';
import { openEvaluationDatabase } from '../support/database.mjs';

export default class SpaceBookProvider implements ApiProvider {
  constructor(private readonly options: ProviderOptions<{ dbPath?: string }> = {}) {}

  id(): string {
    return 'spacebook-chat-service';
  }

  async callApi(prompt: string, context?: CallApiContextParams): Promise<ProviderResponse> {
    // Grading variables must never enter the application service or model context.
    const input = chatRequestSchema.safeParse({
      message: prompt,
      history: context?.vars.history
    });
    if (!input.success) return { error: 'Invalid chat message or conversation history.' };

    try {
      const db = openEvaluationDatabase(this.options.config?.dbPath);
      try {
        const { answer, telemetry } = await new ChatService(db).respond(input.data);
        const tokenUsage = {
          ...(telemetry.promptTokens !== undefined ? { prompt: telemetry.promptTokens } : {}),
          ...(telemetry.completionTokens !== undefined ? { completion: telemetry.completionTokens } : {}),
          ...(telemetry.totalTokens !== undefined ? { total: telemetry.totalTokens } : {}),
          ...(telemetry.cachedInputTokens !== undefined ? { cached: telemetry.cachedInputTokens } : {})
        };
        return {
          output: answer,
          ...(Object.keys(tokenUsage).length ? { tokenUsage } : {}),
          ...(telemetry.estimatedCostUsd !== undefined ? { cost: telemetry.estimatedCostUsd } : {}),
          metadata: { model: telemetry.model }
        };
      } finally {
        db.close();
      }
    } catch (error) {
      if (error instanceof ChatError) return { error: `${error.code}: ${error.message}` };
      return { error: 'SpaceBook evaluation failed. Check that the configured database exists and has been prepared.' };
    }
  }
}
