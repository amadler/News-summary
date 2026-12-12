import type { z } from "zod";
import type { LLMConfig } from "../llm/types.js";
import type { UsageTracker } from "../usage/tracker.js";
import type { RawNewsItem } from "../data/models.js";
import { env } from "../config/env.js";

/**
 * Result of a generic LLM extraction.
 */
export interface LlmExtractionResult<TLLMOutput extends Record<string, unknown>> {
  /** The parsed and validated LLM output. */
  data: TLLMOutput;
  /** Token usage if available. */
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

/**
 * Generic LLM executor that works with any schema's prompt + output schema.
 *
 * Uses OpenRouter (OpenAI-compatible API) as the sole LLM provider.
 * Retries with exponential backoff on failure.
 */
export class LlmExecutor<TLLMOutput extends Record<string, unknown>> {
  private readonly config: LLMConfig;
  private readonly systemPrompt: string;
  private readonly outputSchema: z.ZodType<TLLMOutput>;
  private readonly buildUserPrompt: (news: RawNewsItem) => string;
  private readonly usageTracker?: UsageTracker;

  constructor(
    config: LLMConfig,
    options: {
      systemPrompt: string;
      outputSchema: z.ZodType<TLLMOutput>;
      buildUserPrompt?: (news: RawNewsItem) => string;
      usageTracker?: UsageTracker;
    },
  ) {
    this.config = config;
    this.systemPrompt = options.systemPrompt;
    this.outputSchema = options.outputSchema;
    this.buildUserPrompt =
      options.buildUserPrompt ?? this.defaultBuildUserPrompt;
    this.usageTracker = options.usageTracker;
  }

  /**
   * Default user prompt builder if none provided by the schema.
   */
  private defaultBuildUserPrompt(news: RawNewsItem): string {
    return `Title: ${news.title}\nSnippet: ${news.snippet ?? "(no snippet)"}\nSource: ${news.source}\nPublished: ${news.publishedAt}`;
  }

  /**
   * Extract structured data from a news item using the LLM.
   * Retries with exponential backoff on failure.
   */
  async extract(news: RawNewsItem): Promise<TLLMOutput> {
    const userPrompt = this.buildUserPrompt(news);
    const lastError = await this.attemptWithRetries(userPrompt, news.id);

    throw lastError ?? new Error(`[LlmExecutor] all ${this.config.maxRetries} attempts failed for news ${news.id}`);
  }

  /**
   * Attempt extraction with retries and exponential backoff.
   */
  private async attemptWithRetries(
    userPrompt: string,
    newsId: string,
  ): Promise<Error | null> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      const startTime = Date.now();
      try {
        const result = await this.callOpenRouter(userPrompt, newsId);
        this.recordSuccess(startTime, result);
        return null; // success — no error to throw
      } catch (error) {
        lastError = this.handleAttemptError(error, attempt, startTime);
        if (attempt < this.config.maxRetries) {
          await this.delayBeforeRetry(attempt);
        }
      }
    }

    return lastError;
  }

  /**
   * Record a successful API call.
   */
  private recordSuccess(
    startTime: number,
    result: LlmExtractionResult<TLLMOutput>,
  ): void {
    this.usageTracker?.record({
      service: "openrouter",
      operation: "extract",
      promptTokens: result.usage?.promptTokens,
      completionTokens: result.usage?.completionTokens,
      totalTokens: result.usage?.totalTokens,
      durationMs: Date.now() - startTime,
    });
  }

  /**
   * Handle a failed attempt — log and record error.
   */
  private handleAttemptError(
    error: unknown,
    attempt: number,
    startTime: number,
  ): Error {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error(
      `[LlmExecutor] attempt ${attempt}/${this.config.maxRetries} failed: ${err.message}`,
    );

    this.usageTracker?.record({
      service: "openrouter",
      operation: "extract",
      error: err.message,
      durationMs: Date.now() - startTime,
    });

    return err;
  }

  /**
   * Wait with exponential backoff before the next retry.
   */
  private async delayBeforeRetry(attempt: number): Promise<void> {
    const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10_000);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  /**
   * Call the OpenRouter API (OpenAI-compatible).
   */
  private async callOpenRouter(
    userPrompt: string,
    newsId: string,
  ): Promise<LlmExtractionResult<TLLMOutput>> {
    const apiUrl = `${env.OPENROUTER_BASE_URL}/chat/completions`;
    const model = env.OPENROUTER_MODEL;
    const apiKey = env.OPENROUTER_API_KEY;

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: this.systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "(no body)");
      throw new Error(
        `OpenRouter API returned ${response.status}: ${errorBody.slice(0, 200)}`,
      );
    }

    return this.parseApiResponse(response, newsId);
  }

  /**
   * Parse the API response and validate against the output schema.
   */
  private async parseApiResponse(
    response: Response,
    newsId: string,
  ): Promise<LlmExtractionResult<TLLMOutput>> {
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: {
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
      };
    };

    const text = data?.choices?.[0]?.message?.content;
    if (!text || text.trim().length === 0) {
      throw new Error("Empty response from OpenRouter");
    }

    const parsed = this.parseAndValidate(text, newsId);

    return {
      data: parsed,
      usage: data.usage
        ? {
          promptTokens: data.usage.prompt_tokens,
          completionTokens: data.usage.completion_tokens,
          totalTokens: data.usage.total_tokens,
        }
        : undefined,
    };
  }

  /**
   * Parse and validate LLM response against the schema's output schema.
   */
  private parseAndValidate(raw: string, newsId: string): TLLMOutput {
    const cleaned = this.stripMarkdownFence(raw);
    const jsonStr = this.extractJson(cleaned);

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      throw new Error(
        `[LLM] Failed to parse JSON response for news ${newsId}: ${raw.slice(0, 200)}`,
      );
    }

    const result = this.outputSchema.safeParse(parsed);
    if (!result.success) {
      const issues = result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      throw new Error(
        `[LLM] Validation failed for news ${newsId}: ${issues}`,
      );
    }

    return result.data as TLLMOutput;
  }

  private stripMarkdownFence(raw: string): string {
    return raw
      .replace(/^```(?:json)?\s*\n?/i, "")
      .replace(/\n?```\s*$/m, "")
      .trim();
  }

  private extractJson(raw: string): string {
    const braceStart = raw.indexOf("{");
    const braceEnd = raw.lastIndexOf("}");
    if (braceStart !== -1 && braceEnd !== -1 && braceEnd > braceStart) {
      return raw.slice(braceStart, braceEnd + 1);
    }
    return raw;
  }
}