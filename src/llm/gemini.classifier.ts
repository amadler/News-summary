import { GoogleGenerativeAI } from "@google/generative-ai";
import type { EventClassification, RawNewsItem } from "../data/models.js";
import type { LLMClassifier, LLMConfig } from "./types.js";
import { buildClassificationPrompt, parseClassificationResponse } from "./schemas.js";
import { env } from "../config/env.js";
import type { UsageTracker } from "../usage/tracker.js";

/**
 * Gemini classifier implementing LLMClassifier.
 * Uses @google/generative-ai SDK with structured output (response_mime_type="application/json").
 * Model name is configurable via env.GEMINI_MODEL.
 */
export class GeminiClassifier implements LLMClassifier {
  private readonly model;
  private readonly config: LLMConfig;
  private readonly usageTracker?: UsageTracker;

  constructor(config: LLMConfig, usageTracker?: UsageTracker) {
    this.config = config;
    this.usageTracker = usageTracker;
    const genAI = new GoogleGenerativeAI(config.apiKey);
    this.model = genAI.getGenerativeModel({
      model: env.GEMINI_MODEL,
      generationConfig: {
        responseMimeType: "application/json",
      },
    });
  }

  async classify(news: RawNewsItem): Promise<EventClassification> {
    const prompt = buildClassificationPrompt(news);
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      const startTime = Date.now();
      try {
        const result = await this.model.generateContent(prompt);
        const durationMs = Date.now() - startTime;
        const text = result.response.text();

        // Record usage if usageMetadata is available
        const usage = result.response.usageMetadata;
        if (usage) {
          this.usageTracker?.record({
            service: "gemini",
            operation: "classify",
            promptTokens: usage.promptTokenCount,
            completionTokens: usage.candidatesTokenCount,
            totalTokens: usage.totalTokenCount,
            durationMs,
          });
        } else {
          this.usageTracker?.record({
            service: "gemini",
            operation: "classify",
            durationMs,
          });
        }

        if (!text || text.trim().length === 0) {
          throw new Error("Empty response from Gemini");
        }

        return parseClassificationResponse(text, news.id);
      } catch (error) {
        const durationMs = Date.now() - startTime;
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error(
          `[GeminiClassifier] Attempt ${attempt}/${this.config.maxRetries} failed for news ${news.id}: ${lastError.message}`,
        );

        this.usageTracker?.record({
          service: "gemini",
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

    throw lastError ?? new Error(`[GeminiClassifier] All ${this.config.maxRetries} attempts failed for news ${news.id}`);
  }
}
