import type Database from "better-sqlite3";
import type { sheets_v4 } from "googleapis";
import type { Fetcher } from "./fetchers/types.js";
import type { LLMConfig } from "./llm/types.js";
import { env } from "./config/env.js";
import { initDatabase } from "./storage/sqlite.js";
import { initSheetsClient, getOrCreateSpreadsheet } from "./sheets/index.js";
import { GoogleNewsRssFetcher } from "./fetchers/google-news-rss.fetcher.js";
import { UsageTracker } from "./usage/tracker.js";

/**
 * Result of bootstrapping all infrastructure dependencies.
 */
export interface BootstrapResult {
  db: Database.Database;
  fetchers: Fetcher[];
  llmConfig: LLMConfig;
  sheets: sheets_v4.Sheets | null;
  spreadsheetId: string | null;
  usageTracker: UsageTracker;
}

/**
 * Build LLM config for OpenRouter.
 */
function buildLlmConfig(): LLMConfig {
  const apiKey = env.OPENROUTER_API_KEY;

  if (!apiKey) {
    console.error("❌ Missing OPENROUTER_API_KEY in .env");
    process.exit(1);
  }

  return {
    provider: "openrouter",
    apiKey,
    fallbackProvider: "openrouter",
    fallbackApiKey: apiKey,
    maxRetries: 3,
  };
}

/**
 * Build all news fetchers.
 */
function buildFetchers(usageTracker: UsageTracker): Fetcher[] {
  return [new GoogleNewsRssFetcher(undefined, usageTracker)];
}

/**
 * Initialize Google Sheets client and get/create spreadsheet.
 * Returns null for both if sheets are not configured.
 */
async function buildSheets(): Promise<{
  sheets: sheets_v4.Sheets | null;
  spreadsheetId: string | null;
}> {
  const sheets = initSheetsClient();
  if (!sheets) {
    return { sheets: null, spreadsheetId: null };
  }

  const spreadsheetId = await getOrCreateSpreadsheet(sheets);
  if (!spreadsheetId) {
    console.warn("⚠️  Google Sheets: nie udało się uzyskać spreadsheet ID — sheets wyłączone");
    return { sheets: null, spreadsheetId: null };
  }

  return { sheets, spreadsheetId };
}

/**
 * Bootstrap all infrastructure dependencies for the Morning Radar pipeline.
 * Call once at startup.
 */
export async function bootstrap(): Promise<BootstrapResult> {
  console.log("🚀 Morning Radar starting up...");

  // 1. Init SQLite
  console.log("📦 Initializing SQLite...");
  const db = initDatabase();

  // Init UsageTracker
  const usageTracker = new UsageTracker(db, env.ENABLE_USAGE_TRACKING);

  // 2. Init LLM config
  console.log("🤖 Initializing LLM config...");
  const llmConfig = buildLlmConfig();

  // 3. Init fetchers
  console.log("📡 Initializing fetchers...");
  const fetchers = buildFetchers(usageTracker);

  // 4. Init Google Sheets (optional)
  console.log("📊 Initializing Google Sheets...");
  const { sheets, spreadsheetId } = await buildSheets();

  return { db, fetchers, llmConfig, sheets, spreadsheetId, usageTracker };
}
