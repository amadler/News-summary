import type { z } from "zod";
import type { RawNewsItem } from "../data/models.js";
import type { Fetcher } from "../fetchers/types.js";

/**
 * SchemaDefinition — the contract every research topic implements.
 *
 * Each schema is a TypeScript file exporting a `SchemaDefinition` object.
 * The pipeline framework loads the schema, validates it at runtime, and
 * uses its fields to configure all pipeline steps.
 *
 * @typeParam TLLMOutput - The Zod-inferred type of the LLM output
 * @typeParam TTransformed - The type after optional transform (default = TLLMOutput)
 */
export interface SchemaDefinition<
  TLLMOutput extends Record<string, unknown> = Record<string, unknown>,
  TTransformed = TLLMOutput,
> {
  /** Unique name for this schema, used as the CLI argument and DB filename. */
  name: string;

  /** Human-readable description of what this research topic covers. */
  description: string;

  // ── Phase 1: Fetch ──────────────────────────────────────────
  /** Data source fetchers to use. */
  fetchers: Fetcher[];

  /** Default search query passed to each fetcher via FetcherConfig. */
  defaultQuery?: string;

  /** Maximum items to fetch (passed to FetcherConfig.maxItems). */
  maxItems?: number;

  // ── Phase 2: Filter & Score (optional) ──────────────────────
  /** Keywords to filter news by (optional — if absent, no keyword filtering). */
  keywords?: string[];

  /** Scorer function to rank news items (optional — if absent, no scoring step). */
  scorer?: (item: RawNewsItem) => number;

  // ── Phase 3: LLM Extraction ─────────────────────────────────
  llm: {
    /** System prompt for the LLM (optional — autoSchema generuje z .describe()). */
    systemPrompt?: string;
    /** Zod schema for the LLM's JSON output. */
    outputSchema: z.ZodType<TLLMOutput>;
    /**
     * Build the user message for a specific news item.
     * Defaults to: `${systemPrompt}\n\nTitle: ${news.title}\nSnippet: ${news.snippet ?? ""}\nSource: ${news.source}`
     */
    buildUserPrompt?: (news: RawNewsItem) => string;
  };

  // ── Phase 3b: Transform (optional, default: passthrough) ────
  /**
   * Optional post-LLM transformation.
   * Receives the parsed LLM output and the original raw news item.
   * If omitted, TLLMOutput is used directly as TTransformed.
   */
  transform?: (data: TLLMOutput, original: RawNewsItem) => TTransformed;

  // ── Phase 4: Storage (optional — autoSchema generuje z Zod) ─
  storage?: {
    /** SQL to create the storage table(s). */
    createTableSQL: string;
    /** Map a transformed item to a row for insertion. */
    mapToRow: (item: TTransformed) => Record<string, unknown>;
    /** SQL INSERT statement with placeholders matching mapToRow keys. */
    insertSQL: string;
    /** Optional: SQL to create indexes after table creation. */
    createIndexesSQL?: string;
  };

  // ── Phase 5: Output (optional — autoSchema generuje z Zod) ──
  output?: {
    /** Column headers for the Google Sheets output. */
    sheetsColumns: string[];
    /** Map a transformed item to a row of values for sheets. */
    mapToRow: (item: TTransformed) => (string | number | boolean)[];
    /** Optional: sheet tab name (defaults to schema name). */
    sheetTabName?: string;
  };
}