import type { EventClassification, RawNewsItem } from "../data/models.js";
import type { LLMClassifier, LLMConfig } from "./types.js";
import { buildClassificationPrompt, parseClassificationResponse } from "./schemas.js";
import type { UsageTracker } from "../usage/tracker.js";

/**
 * DeepSeek classifier implementing LLMClassifier.
 * Uses native fetch to call DeepSeek API (or OpenRouter) with JSON mode.
 *
 * The API URL and model name are configurable so you can point it at
 * OpenRouter (https://openrouter.ai/api/v1) or any OpenAI-compatible endpoint.
 */
export class DeepSeekClassifier implements LLMClassifier {
  private readonly config: LLMConfig;
  private readonly apiUrl: string;
  private readonly model: string;
  private readonly usageTracker?: UsageTracker;

  constructor(
    config: LLMConfig,
    options?: { apiUrl?: string; model?: string },
    usageTracker?: UsageTracker,
  ) {
    this.config = config;
    this.apiUrl = options?.apiUrl ?? "https://api.deepseek.com/v1/chat/completions";
    this.model = options?.model ?? "deepseek-chat";
    this.usageTracker = usageTracker;
  }

  async classify(news: RawNewsItem): Promise<EventClassification> {
    const prompt = buildClassificationPrompt(news);
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      const startTime = Date.now();
      try {
        const response = await fetch(this.apiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: this.model,
            messages: [
              {
                role: "system",
                content:
                  "You are a news classifier for a market radar system. Always respond with valid JSON matching the requested schema.",
              },
              {
                role: "user",
                content: prompt,
              },
            ],
            response_format: { type: "json_object" },
          }),
        });

        const durationMs = Date.now() - startTime;

        if (!response.ok) {
          const errorBody = await response.text().catch(() => "(no body)");
          this.usageTracker?.record({
            service: "deepseek",
            operation: "classify",
            httpStatus: response.status,
            error: errorBody.slice(0, 200),
            durationMs,
          });
          throw new Error(
            `DeepSeek API returned ${response.status}: ${errorBody}`,
          );
        }

        const data = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
          usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
        };

        const text = data?.choices?.[0]?.message?.content;

        // Record usage with token counts
        this.usageTracker?.record({
          service: "deepseek",
          operation: "classify",
          promptTokens: data.usage?.prompt_tokens,
          completionTokens: data.usage?.completion_tokens,
          totalTokens: data.usage?.total_tokens,
          durationMs,
        });

        if (!text || text.trim().length === 0) {
          throw new Error("Empty response from DeepSeek");
        }

        return parseClassificationResponse(text, news.id);
      } catch (error) {
        const durationMs = Date.now() - startTime;
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error(
          `[DeepSeekClassifier] Attempt ${attempt}/${this.config.maxRetries} failed for news ${news.id}: ${lastError.message}`,
        );

        this.usageTracker?.record({
          service: "deepseek",
          operation: "classify",
          error: lastError.message,
          durationMs,
        });

        if (attempt < this.config.maxRetries) {
          // Exponential backoff: 1s, 2s, 4s, ...
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10_000);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError ?? new Error(`[DeepSeekClassifier] All ${this.config.maxRetries} attempts failed for news ${news.id}`);
  }
}
