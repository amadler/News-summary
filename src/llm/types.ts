import type { RawNewsItem } from "../data/models.js";
import type { EventClassification } from "../../schemas/morning-radar/models.js";

/**
 * LLM provider identifier.
 */
export type LLMProvider = "openrouter";

/**
 * Configuration for an LLM classifier.
 */
export interface LLMConfig {
  /** Primary provider to use. */
  provider: LLMProvider;
  /** API key for the primary provider. */
  apiKey: string;
  /** Fallback provider if primary fails. */
  fallbackProvider: LLMProvider;
  /** API key for the fallback provider. */
  fallbackApiKey: string;
  /** Maximum number of retry attempts on failure. */
  maxRetries: number;
}

/**
 * LLMClassifier interface — every LLM adapter implements this.
 */
export interface LLMClassifier {
  /**
   * Classify a single raw news item into an EventClassification.
   * Throws on API errors after exhausting retries.
   */
  classify(news: RawNewsItem): Promise<EventClassification>;
}
