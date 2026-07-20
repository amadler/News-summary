import type Database from "better-sqlite3";
import type { sheets_v4 } from "googleapis";
import type { Fetcher } from "./fetchers/types.js";
import type { LLMClassifier, LLMConfig } from "./llm/types.js";
import { env } from "./config/env.js";
import { initDatabase } from "./storage/sqlite.js";
import { initSheetsClient, getOrCreateSpreadsheet } from "./sheets/index.js";
import { GeminiClassifier } from "./llm/gemini.classifier.js";
import { DeepSeekClassifier } from "./llm/deepseek.classifier.js";
import { GdeltFetcher } from "./fetchers/gdelt.fetcher.js";
import { GoogleNewsRssFetcher } from "./fetchers/google-news-rss.fetcher.js";
import { UsageTracker } from "./usage/tracker.js";

/**
 * Result of bootstrapping all infrastructure dependencies.
 */
export interface BootstrapResult {
  db: Database.Database;
  fetchers: Fetcher[];
  primaryClassifier: LLMClassifier;
  fallbackClassifier: LLMClassifier;
  llmConfig: LLMConfig;
  sheets: sheets_v4.Sheets | null;
  spreadsheetId: string | null;
  usageTracker: UsageTracker;
}

/**
 * Build LLM config and classifiers.
 */
function buildLlmConfig(): {
  llmConfig: LLMConfig;
  primaryProvider: string;
  fallbackProvider: string;
  primaryApiKey: string;
  fallbackApiKey: string | undefined;
} {
  const primaryProvider = env.LLM_PRIMARY_PROVIDER;
  const fallbackProvider = env.LLM_FALLBACK_PROVIDER;

  const primaryApiKey =
    primaryProvider === "gemini"
      ? env.GEMINI_API_KEY
      : env.DEEPSEEK_API_KEY;
  const fallbackApiKey =
    fallbackProvider === "gemini"
      ? env.GEMINI_API_KEY
      : env.DEEPSEEK_API_KEY;

  if (!primaryApiKey) {
    console.error(
      `❌ Missing API key for primary provider "${primaryProvider}". Set ${primaryProvider === "gemini" ? "GEMINI_API_KEY" : "DEEPSEEK_API_KEY"} in .env`,
    );
    process.exit(1);
  }

  const llmConfig: LLMConfig = {
    provider: primaryProvider,
    apiKey: primaryApiKey,
    fallbackProvider,
    fallbackApiKey: fallbackApiKey ?? "",
    maxRetries: 3,
  };

  return { llmConfig, primaryProvider, fallbackProvider, primaryApiKey, fallbackApiKey };
}

/**
 * Build all LLM classifiers (primary + fallback).
 */
function buildClassifiers(
  usageTracker: UsageTracker,
  llmConfig: LLMConfig,
  primaryProvider: string,
  fallbackProvider: string,
  primaryApiKey: string,
  fallbackApiKey: string | undefined,
): {
  primaryClassifier: LLMClassifier;
  fallbackClassifier: LLMClassifier;
} {
  const deepseekOptions = {
    apiUrl: `${env.DEEPSEEK_BASE_URL}/chat/completions`,
    model: env.DEEPSEEK_MODEL,
  };

  const primaryClassifier: LLMClassifier =
    primaryProvider === "gemini"
      ? new GeminiClassifier(llmConfig, usageTracker)
      : new DeepSeekClassifier(llmConfig, deepseekOptions, usageTracker);

  const fallbackClassifier: LLMClassifier =
    fallbackProvider === "gemini"
      ? new GeminiClassifier({ ...llmConfig, provider: "gemini", apiKey: fallbackApiKey ?? "" }, usageTracker)
      : new DeepSeekClassifier(
          { ...llmConfig, provider: "deepseek", apiKey: fallbackApiKey ?? "" },
          deepseekOptions,
          usageTracker,
        );

  return { primaryClassifier, fallbackClassifier };
}

/**
 * Build all news fetchers.
 */
function buildFetchers(usageTracker: UsageTracker): Fetcher[] {
  return [new GdeltFetcher(undefined, usageTracker), new GoogleNewsRssFetcher(undefined, usageTracker)];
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

  // 2. Init LLM config + classifiers
  console.log("🤖 Initializing LLM config and classifiers...");
  const { llmConfig, primaryProvider, fallbackProvider, primaryApiKey, fallbackApiKey } = buildLlmConfig();
  const { primaryClassifier, fallbackClassifier } = buildClassifiers(
    usageTracker,
    llmConfig,
    primaryProvider,
    fallbackProvider,
    primaryApiKey,
    fallbackApiKey,
  );

  // 3. Init fetchers
  console.log("📡 Initializing fetchers...");
  const fetchers = buildFetchers(usageTracker);

  // 4. Init Google Sheets (optional)
  console.log("📊 Initializing Google Sheets...");
  const { sheets, spreadsheetId } = await buildSheets();

  return { db, fetchers, primaryClassifier, fallbackClassifier, llmConfig, sheets, spreadsheetId, usageTracker };
}