import type Database from "better-sqlite3";
import type { sheets_v4 } from "googleapis";
import type { EventClassification, RawNewsItem, RadarSignal } from "../data/models.js";
import type { Fetcher } from "../fetchers/types.js";
import type { LLMClassifier, LLMConfig } from "../llm/types.js";
import type { PipelineLogger } from "../usage/pipeline-logger.js";
import type { UsageTracker } from "../usage/tracker.js";

/**
 * Shared context available to every pipeline step.
 * Holds infrastructure dependencies and error collection.
 */
export interface PipelineContext {
  db: Database.Database;
  fetchers: Fetcher[];
  primaryClassifier: LLMClassifier;
  fallbackClassifier: LLMClassifier;
  /** LLM config for generic schema-agnostic LLM executor. */
  llmConfig: LLMConfig;
  sheets: sheets_v4.Sheets | null;
  spreadsheetId: string | null;
  errors: string[];
  logger: PipelineLogger;
  usageTracker: UsageTracker;
  /** Optional schema name for the current pipeline run. */
  schemaName?: string;
}

/**
 * Mutable state that flows through the pipeline.
 * Each step reads from and writes to this object.
 */
export interface PipelineState {
  allNews: RawNewsItem[];
  scoredNews: RawNewsItem[];
  classifications: EventClassification[];
  signals: RadarSignal[];
}

/**
 * A single step in the Morning Radar pipeline.
 * Each step has a name (for logging) and an execute method
 * that receives the shared context and mutable state.
 */
export interface PipelineStep {
  readonly name: string;
  execute(ctx: PipelineContext, state: PipelineState): Promise<void>;
}
