import type { EventClassification, RawNewsItem } from "../data/models.js";
import type { LLMClassifier, LLMConfig } from "./types.js";
import { buildClassificationPrompt, parseClassificationResponse } from "./schemas.js";

/**
 * DeepSeek classifier implementing LLMClassifier.
 * Uses native fetch to call DeepSeek API with JSON mode.
 */
export class DeepSeekClassifier implements LLMClassifier {
  private readonly config: LLMConfig;
  private readonly apiUrl = "https://api.deepseek.com/v1/chat/completions";

  constructor(config: LLMConfig) {
    this.config = config;
  }

  async classify(news: RawNewsItem): Promise<EventClassification> {
    const prompt = buildClassificationPrompt(news);
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      try {
        const response = await fetch(this.apiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify({
            model: "deepseek-chat",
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

        if (!response.ok) {
          const errorBody = await response.text().catch(() => "(no body)");
          throw new Error(
            `DeepSeek API returned ${response.status}: ${errorBody}`,
          );
        }

        const data = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
        };

        const text = data?.choices?.[0]?.message?.content;

        if (!text || text.trim().length === 0) {
          throw new Error("Empty response from DeepSeek");
        }

        return parseClassificationResponse(text, news.id);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error(
          `[DeepSeekClassifier] Attempt ${attempt}/${this.config.maxRetries} failed for news ${news.id}: ${lastError.message}`,
        );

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
