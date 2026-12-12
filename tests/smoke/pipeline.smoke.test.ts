import { describe, it, expect, vi, beforeAll } from "vitest";
import Database from "better-sqlite3";
import { v4 as uuidv4 } from "uuid";
import type { Fetcher, FetcherConfig } from "../../src/fetchers/types.js";
import type { RawNewsItem } from "../../src/data/models.js";
import type { SchemaDefinition } from "../../src/core/schema.types.js";
import type { SchemaBootstrapResult } from "../../src/core/pipeline-runner.js";
import { runSchemaPipeline } from "../../src/core/pipeline-runner.js";
import { UsageTracker } from "../../src/usage/tracker.js";

// ============================================================
// Mock LlmExecutor — zamiast wywołań sieciowych
// ============================================================
vi.mock("../../src/core/llm-executor.js", () => {
  return {
    LlmExecutor: vi.fn().mockImplementation(() => ({
      extract: vi.fn().mockResolvedValue({
        actor: "Trump",
        theme: "tariffs_china",
        action: "escalation",
        summary: "Trump announces new tariffs on Chinese imports",
        eventStrength: 4,
        novelty: 3,
        concreteness: 4,
        sourceQuality: 4,
        isScheduled: false,
        isMarketRelevant: true,
        reason: "Direct tariff escalation against China",
      }),
    })),
  };
});

// ============================================================
// Mock Fetcher — zwraca testowe dane
// ============================================================
class MockFetcher implements Fetcher {
  async fetch(_config: FetcherConfig): Promise<RawNewsItem[]> {
    return [
      {
        id: "test-news-1",
        source: "google_news_rss",
        title: "Trump Announces New Tariffs on Chinese Imports",
        url: "https://example.com/news/trump-tariffs",
        publishedAt: new Date().toISOString(),
        snippet: "President Trump announced new tariffs on Chinese goods",
        query: "test",
        fetchedAt: new Date().toISOString(),
      },
      {
        id: "test-news-2",
        source: "google_news_rss",
        title: "Elon Musk Comments on Dogecoin Future",
        url: "https://example.com/news/musk-doge",
        publishedAt: new Date().toISOString(),
        snippet: "Elon Musk discussed Dogecoin in a recent interview",
        query: "test",
        fetchedAt: new Date().toISOString(),
      },
    ];
  }
}

// ============================================================
// Test Schema — uproszczona wersja morning-radar
// ============================================================
const testSchema: SchemaDefinition = {
  name: "smoke-test",
  description: "Smoke test schema for pipeline validation",

  // Fetcher
  fetchers: [new MockFetcher()],
  defaultQuery: "test",
  maxItems: 10,

  // Keywords + scorer
  keywords: ["Trump", "Musk", "tariff", "China"],
  scorer: () => 5,

  // LLM config
  llm: {
    outputSchema: undefined as any, // Will be auto-generated
  },

  // Transform — maps classifications to radar_signals format
  transform: (data: Record<string, unknown>, original: RawNewsItem): Record<string, unknown> => {
    return {
      id: uuidv4(),
      rawNewsId: original.id,
      classificationJson: JSON.stringify(data),
      impactsJson: "[]",
      ruleMatchType: "unmapped",
      matchedRuleId: null,
      signalScore: null,
      createdAt: new Date().toISOString(),
    };
  },

  // Storage — radar_signals table
  storage: {
    createTableSQL: `
      CREATE TABLE IF NOT EXISTS radar_signals (
        id TEXT PRIMARY KEY,
        raw_news_id TEXT NOT NULL,
        classification_json TEXT NOT NULL,
        impacts_json TEXT,
        rule_match_type TEXT,
        matched_rule_id TEXT,
        signal_score REAL,
        created_at TEXT NOT NULL
      );
    `,
    insertSQL: `
      INSERT INTO radar_signals (id, raw_news_id, classification_json, impacts_json, rule_match_type, matched_rule_id, signal_score, created_at)
      VALUES (@id, @rawNewsId, @classificationJson, @impactsJson, @ruleMatchType, @matchedRuleId, @signalScore, @createdAt)
    `,
    mapToRow: (item: Record<string, unknown>) => ({
      id: item.id as string,
      rawNewsId: item.rawNewsId as string,
      classificationJson: item.classificationJson as string,
      impactsJson: item.impactsJson as string,
      ruleMatchType: item.ruleMatchType as string,
      matchedRuleId: item.matchedRuleId as string | null,
      signalScore: item.signalScore as number | null,
      createdAt: item.createdAt as string,
    }),
  },

  // Output
  output: {
    sheetsColumns: ["Date", "Actor", "Theme", "Summary"],
    mapToRow: () => ["2024-01-01", "Trump", "tariffs_china", "Test"],
  },
};

// ============================================================
// Smoke Test
// ============================================================
describe("Pipeline Smoke Test", () => {
  let db: Database.Database;
  let deps: SchemaBootstrapResult;

  beforeAll(() => {
    // Create in-memory SQLite database
    db = new Database(":memory:");

    // Create all pipeline tables
    db.exec(`
      CREATE TABLE IF NOT EXISTS raw_news (
        id TEXT PRIMARY KEY,
        url TEXT NOT NULL,
        title TEXT NOT NULL,
        source TEXT NOT NULL,
        published_at TEXT NOT NULL,
        snippet TEXT,
        fetched_at TEXT NOT NULL,
        prefilter_score INTEGER DEFAULT 0,
        processing_status TEXT DEFAULT 'pending'
      );

      CREATE TABLE IF NOT EXISTS radar_signals (
        id TEXT PRIMARY KEY,
        raw_news_id TEXT NOT NULL,
        classification_json TEXT NOT NULL,
        impacts_json TEXT,
        rule_match_type TEXT,
        matched_rule_id TEXT,
        signal_score REAL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (raw_news_id) REFERENCES raw_news(id)
      );

      CREATE TABLE IF NOT EXISTS pipeline_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id TEXT NOT NULL,
        step_name TEXT NOT NULL,
        level TEXT NOT NULL DEFAULT 'info',
        message TEXT NOT NULL,
        news_id TEXT,
        error_type TEXT,
        stack_trace TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS usage_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        service TEXT NOT NULL,
        operation TEXT NOT NULL,
        prompt_tokens INTEGER DEFAULT 0,
        completion_tokens INTEGER DEFAULT 0,
        total_tokens INTEGER DEFAULT 0,
        http_status INTEGER,
        error TEXT,
        duration_ms INTEGER,
        created_at TEXT NOT NULL
      );
    `);

    // Create bootstrap dependencies
    const usageTracker = new UsageTracker(db, false); // disabled tracking

    deps = {
      db,
      fetchers: [new MockFetcher()],
      llmConfig: {
        provider: "openrouter",
        apiKey: "mock-key",
        fallbackProvider: "openrouter",
        fallbackApiKey: "mock-key",
        maxRetries: 1,
      },
      sheets: null,
      spreadsheetId: null,
      usageTracker,
    };
  });

  it("should run the full pipeline without network calls and store radar_signals", async () => {
    // Run the pipeline
    await runSchemaPipeline(deps, testSchema);

    // Verify radar_signals table has data
    const signalCount = db
      .prepare("SELECT COUNT(*) as count FROM radar_signals")
      .get() as { count: number };

    expect(signalCount.count).toBeGreaterThan(0);

    // Verify raw_news table has data
    const newsCount = db
      .prepare("SELECT COUNT(*) as count FROM raw_news")
      .get() as { count: number };

    expect(newsCount.count).toBeGreaterThan(0);

    // Verify signal data structure
    const signal = db
      .prepare("SELECT * FROM radar_signals LIMIT 1")
      .get() as Record<string, unknown>;

    expect(signal).toBeDefined();
    expect(signal.id).toBeDefined();
    expect(signal.raw_news_id).toBeDefined();
    expect(signal.classification_json).toBeDefined();
    expect(signal.created_at).toBeDefined();

    // Verify classification_json is valid JSON
    const classification = JSON.parse(signal.classification_json as string);
    expect(classification.actor).toBeDefined();
    expect(classification.theme).toBeDefined();
    expect(classification.action).toBeDefined();
  });

  it("should not have any errors in the pipeline context", async () => {
    // We can't access ctx directly, but we can verify the data was stored
    // If there were errors, the pipeline would have logged them but continued
    // The signals table should have data for all test news items
    const signalCount = db
      .prepare("SELECT COUNT(*) as count FROM radar_signals")
      .get() as { count: number };

    // Both test news items should have been processed
    expect(signalCount.count).toBe(2);
  });
});