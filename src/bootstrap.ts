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

/**
 * Result of bootstrapping all infrastructure dependencies.
 */
export interface BootstrapResult {
  db: Database.Database;
  fetchers: Fetcher[];
  primaryClassifier: LLMClassifier;
  fallbackClassifier: LLMClassifier;
  sheets: sheets_v4.Sheets | null;
  spreadsheetId: string | null;
}

/**
 * Build all LLM classifiers (primary + fallback).
 */
function buildClassifiers(): {
  primaryClassifier: LLMClassifier;
  fallbackClassifier: LLMClassifier;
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

  const deepseekOptions = {
    apiUrl: `${env.DEEPSEEK_BASE_URL}/chat/completions`,
    model: env.DEEPSEEK_MODEL,
  };

  const primaryClassifier: LLMClassifier =
    primaryProvider === "gemini"
      ? new GeminiClassifier(llmConfig)
      : new DeepSeekClassifier(llmConfig, deepseekOptions);

  const fallbackClassifier: LLMClassifier =
    fallbackProvider === "gemini"
      ? new GeminiClassifier({ ...llmConfig, provider: "gemini", apiKey: fallbackApiKey ?? "" })
      : new DeepSeekClassifier(
          { ...llmConfig, provider: "deepseek", apiKey: fallbackApiKey ?? "" },
          deepseekOptions,
        );

  return { primaryClassifier, fallbackClassifier };
}

/**
 * Build all news fetchers.
 */
function buildFetchers(): Fetcher[] {
  return [new GdeltFetcher(), new GoogleNewsRssFetcher()];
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

  // 2. Init LLM classifiers
  console.log("🤖 Initializing LLM classifiers...");
  const { primaryClassifier, fallbackClassifier } = buildClassifiers();

  // 3. Init fetchers
  console.log("📡 Initializing fetchers...");
  const fetchers = buildFetchers();

  // 4. Init Google Sheets (optional)
  console.log("📊 Initializing Google Sheets...");
  const { sheets, spreadsheetId } = await buildSheets();

  return { db, fetchers, primaryClassifier, fallbackClassifier, sheets, spreadsheetId };
}