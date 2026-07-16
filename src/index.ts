import cron from "node-cron";
import { env } from "./config/env.js";
import { initDatabase } from "./storage/sqlite.js";
import { initSheetsClient, getOrCreateSpreadsheet } from "./sheets/index.js";
import { GeminiClassifier } from "./llm/gemini.classifier.js";
import { DeepSeekClassifier } from "./llm/deepseek.classifier.js";
import { GdeltFetcher } from "./fetchers/gdelt.fetcher.js";
import { GoogleNewsRssFetcher } from "./fetchers/google-news-rss.fetcher.js";
import { runMorningRadar } from "./jobs/morning-radar.job.js";
import type { LLMConfig } from "./llm/types.js";
import type { Fetcher } from "./fetchers/types.js";

// ============================================================
// Bootstrap
// ============================================================

async function main(): Promise<void> {
  console.log("🚀 Morning Radar starting up...");

  // ── 1. Init SQLite ──────────────────────────────────────
  console.log("📦 Initializing SQLite...");
  const db = initDatabase();

  // ── 2. Init LLM classifiers ──────────────────────────────
  console.log("🤖 Initializing LLM classifiers...");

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

  const primaryClassifier =
    primaryProvider === "gemini"
      ? new GeminiClassifier(llmConfig)
      : new DeepSeekClassifier(llmConfig, {
          apiUrl: `${env.DEEPSEEK_BASE_URL}/chat/completions`,
          model: env.DEEPSEEK_MODEL,
        });

  const fallbackClassifier =
    fallbackProvider === "gemini"
      ? new GeminiClassifier({
          ...llmConfig,
          provider: "gemini",
          apiKey: fallbackApiKey ?? "",
        })
      : new DeepSeekClassifier(
          {
            ...llmConfig,
            provider: "deepseek",
            apiKey: fallbackApiKey ?? "",
          },
          {
            apiUrl: `${env.DEEPSEEK_BASE_URL}/chat/completions`,
            model: env.DEEPSEEK_MODEL,
          },
        );

  // ── 3. Init fetchers ────────────────────────────────────
  console.log("📡 Initializing fetchers...");
  const fetchers: Fetcher[] = [
    new GdeltFetcher(),
    new GoogleNewsRssFetcher(),
  ];

  // ── 4. Init Google Sheets (optional) ────────────────────
  console.log("📊 Initializing Google Sheets...");
  let sheetsClient = initSheetsClient();
  let spreadsheetId: string | null = null;

  if (sheetsClient) {
    spreadsheetId = await getOrCreateSpreadsheet(sheetsClient);
    if (!spreadsheetId) {
      console.warn(
        "⚠️  Google Sheets: nie udało się uzyskać spreadsheet ID — sheets wyłączone",
      );
      sheetsClient = null;
    }
  }

  // ── 5. Schedule the pipeline ──────────────────────────
  const cronSchedule = env.CRON_SCHEDULE;
  const timezone = env.TIMEZONE;

  console.log(`⏰ Scheduling pipeline: cron="${cronSchedule}" tz="${timezone}"`);

  const task = cron.schedule(
    cronSchedule,
    () => {
      console.log("⏰ Cron fired — running Morning Radar pipeline...");
      runMorningRadar(
        db,
        fetchers,
        primaryClassifier,
        fallbackClassifier,
        sheetsClient,
        spreadsheetId,
      ).catch((err) => {
        console.error("❌ Unhandled pipeline error:", err);
      });
    },
    {
      scheduled: true,
      timezone,
    },
  );

  console.log("🚀 Morning Radar started. Waiting for schedule...");

  // ── 6. Graceful shutdown ───────────────────────────────
  const shutdown = () => {
    console.log("\n🛑 Shutting down Morning Radar...");
    task.stop();
    db.close();
    console.log("👋 Goodbye!");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// ── Run ──────────────────────────────────────────────────
main().catch((err) => {
  console.error("❌ Fatal error during startup:", err);
  process.exit(1);
});