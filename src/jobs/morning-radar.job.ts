import type Database from "better-sqlite3";
import { v4 as uuidv4 } from "uuid";
import type { sheets_v4 } from "googleapis";
import type { RawNewsItem, RadarSignal, EventClassification } from "../data/models.js";
import { impactRules } from "../data/impact-rules.js";
import type { Fetcher } from "../fetchers/types.js";
import type { LLMClassifier } from "../llm/types.js";
import { filterByKeywords } from "../filters/keyword-filter.js";
import { rankAndCap } from "../filters/scoring.js";
import { mapEventToAssets } from "../mapping/map-event-to-assets.js";
import {
  appendEvents,
  appendAssetMap,
  appendMorningBrief,
} from "../sheets/index.js";
import { saveRawNews, updateRawNewsStatus, saveRadarSignal } from "../storage/processed-news.repository.js";
import { env } from "../config/env.js";
import { initDatabase } from "../storage/sqlite.js";
import { GdeltFetcher } from "../fetchers/gdelt.fetcher.js";
import { GoogleNewsRssFetcher } from "../fetchers/google-news-rss.fetcher.js";
import { GeminiClassifier } from "../llm/gemini.classifier.js";
import { DeepSeekClassifier } from "../llm/deepseek.classifier.js";
import {
  initSheetsClient,
  getOrCreateSpreadsheet,
  ensureSheetTab,
  SHEET_TAB_EVENTS,
  SHEET_TAB_ASSET_MAP,
  SHEET_TAB_MORNING_BRIEF,
} from "../sheets/index.js";

/**
 * Run the full Morning Radar pipeline (8 steps).
 *
 * Each step is wrapped in try/catch so that a failure in one step
 * does not block subsequent steps. Errors are collected and reported
 * at the end.
 *
 * @param db - SQLite database instance
 * @param fetchers - Array of news fetchers (GDELT, Google News RSS, etc.)
 * @param primaryClassifier - Primary LLM classifier (e.g. Gemini)
 * @param fallbackClassifier - Fallback LLM classifier (e.g. DeepSeek)
 * @param sheets - Google Sheets API client (nullable if not configured)
 * @param spreadsheetId - Google Sheets spreadsheet ID (nullable if not configured)
 */
export async function runMorningRadar(
  db: Database.Database,
  fetchers: Fetcher[],
  primaryClassifier: LLMClassifier,
  fallbackClassifier: LLMClassifier,
  sheets: sheets_v4.Sheets | null,
  spreadsheetId: string | null,
): Promise<void> {
  const errors: string[] = [];
  let allNews: RawNewsItem[] = [];
  let scoredNews: RawNewsItem[] = [];
  let signals: RadarSignal[] = [];

  // ============================================================
  // Step 1: Fetch news from all sources
  // ============================================================
  console.log("📡 Step 1/8: Fetching news from sources...");
  try {
    const results = await Promise.allSettled(
      fetchers.map((f) => f.fetch("")),
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        allNews.push(...result.value);
      } else {
        const reason = result.reason instanceof Error
          ? result.reason.message
          : String(result.reason);
        errors.push(`Fetch error: ${reason}`);
        console.error(`  ❌ Fetcher error: ${reason}`);
      }
    }

    console.log(`  ✅ Fetched ${allNews.length} total news items`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Step 1 (fetch) failed: ${msg}`);
    console.error(`  ❌ Step 1 failed:`, err);
  }

  // ============================================================
  // Step 2: Save raw news to SQLite
  // ============================================================
  console.log("💾 Step 2/8: Saving raw news to SQLite...");
  try {
    const savedCount = saveRawNews(db, allNews);
    console.log(`  ✅ Saved ${savedCount} new items to SQLite (${allNews.length - savedCount} duplicates skipped)`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Step 2 (save to SQLite) failed: ${msg}`);
    console.error(`  ❌ Step 2 failed:`, err);
  }

  // ============================================================
  // Step 3: Keyword filter
  // ============================================================
  console.log("🔍 Step 3/8: Applying keyword filter...");
  try {
    const before = allNews.length;
    scoredNews = filterByKeywords(allNews);
    console.log(`  ✅ ${scoredNews.length}/${before} passed keyword filter`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Step 3 (keyword filter) failed: ${msg}`);
    console.error(`  ❌ Step 3 failed:`, err);
  }

  // ============================================================
  // Step 4: Scoring — rankAndCap (score >= 3, max MAX_LLM_NEWS)
  // ============================================================
  console.log("📊 Step 4/8: Scoring and ranking...");
  try {
    const before = scoredNews.length;
    scoredNews = rankAndCap(scoredNews, env.MAX_LLM_NEWS, 3);
    console.log(
      `  ✅ ${scoredNews.length}/${before} passed scoring (score >= 3, max ${env.MAX_LLM_NEWS})`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Step 4 (scoring) failed: ${msg}`);
    console.error(`  ❌ Step 4 failed:`, err);
  }

  // ============================================================
  // Step 5: LLM classification with fallback
  // ============================================================
  console.log("🤖 Step 5/8: LLM classification...");
  const classifications: EventClassification[] = [];
  try {
    for (const news of scoredNews) {
      try {
        // Try primary classifier first
        const classification = await primaryClassifier.classify(news);
        classifications.push(classification);
        updateRawNewsStatus(db, news.id, "classified");
      } catch (primaryErr) {
        // Fallback to secondary classifier
        console.warn(
          `  ⚠️ Primary classifier failed for "${news.title.slice(0, 60)}...", trying fallback...`,
        );
        try {
          const classification = await fallbackClassifier.classify(news);
          classifications.push(classification);
          updateRawNewsStatus(db, news.id, "classified");
        } catch (fallbackErr) {
          const msg = fallbackErr instanceof Error
            ? fallbackErr.message
            : String(fallbackErr);
          errors.push(`LLM classification failed for news ${news.id}: ${msg}`);
          updateRawNewsStatus(db, news.id, "error");
          console.error(`  ❌ Both classifiers failed for news ${news.id}`);
        }
      }
    }
    console.log(
      `  ✅ Classified ${classifications.length}/${scoredNews.length} items successfully`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Step 5 (LLM classification) failed: ${msg}`);
    console.error(`  ❌ Step 5 failed:`, err);
  }

  // ============================================================
  // Step 6: Map events to assets using rule engine
  // ============================================================
  console.log("🗺️ Step 6/8: Mapping events to assets...");
  try {
    signals = classifications.map((classification, index) => {
      const mapping = mapEventToAssets(classification, impactRules);
      return {
        id: uuidv4(),
        rawNews: scoredNews[index],
        classification,
        impacts: mapping.impacts,
        ruleMatchType: mapping.matchType,
        matchedRuleId: mapping.matchedRuleId,
        createdAt: new Date().toISOString(),
      };
    });

    const mapped = signals.filter((s) => s.ruleMatchType !== "unmapped").length;
    const unmapped = signals.length - mapped;
    console.log(
      `  ✅ Mapped ${signals.length} signals (${mapped} mapped, ${unmapped} unmapped)`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Step 6 (mapping) failed: ${msg}`);
    console.error(`  ❌ Step 6 failed:`, err);
  }

  // ============================================================
  // Step 7: Save radar signals to SQLite
  // ============================================================
  console.log("💾 Step 7/8: Saving radar signals to SQLite...");
  try {
    for (const signal of signals) {
      saveRadarSignal(db, signal);
    }
    console.log(`  ✅ Saved ${signals.length} radar signals to SQLite`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Step 7 (save signals) failed: ${msg}`);
    console.error(`  ❌ Step 7 failed:`, err);
  }

  // ============================================================
  // Step 8: Write to Google Sheets
  // ============================================================
  console.log("📊 Step 8/8: Writing to Google Sheets...");
  if (sheets && spreadsheetId) {
    try {
      // Ensure all required sheet tabs exist before writing
      const tabs = [
        { name: SHEET_TAB_EVENTS, label: "Events" },
        { name: SHEET_TAB_ASSET_MAP, label: "AssetMap" },
        { name: SHEET_TAB_MORNING_BRIEF, label: "MorningBrief" },
      ];
      for (const tab of tabs) {
        const ok = await ensureSheetTab(sheets, spreadsheetId, tab.name);
        if (!ok) {
          errors.push(`Cannot ensure sheet tab "${tab.label}"`);
          console.error(`  ❌ Cannot ensure sheet tab "${tab.label}" — skipping step 8`);
          return;
        }
      }

      const eventsResult = await appendEvents(sheets, spreadsheetId, signals);
      if (!eventsResult.success) {
        errors.push(`appendEvents: ${eventsResult.error ?? "unknown error"}`);
      }

      const assetMapResult = await appendAssetMap(
        sheets,
        spreadsheetId,
        signals,
      );
      if (!assetMapResult.success) {
        errors.push(
          `appendAssetMap: ${assetMapResult.error ?? "unknown error"}`,
        );
      }

      const briefResult = await appendMorningBrief(
        sheets,
        spreadsheetId,
        signals,
        env.MAX_BRIEF_ROWS,
      );
      if (!briefResult.success) {
        errors.push(
          `appendMorningBrief: ${briefResult.error ?? "unknown error"}`,
        );
      }

      console.log(`  ✅ Google Sheets updated successfully`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Step 8 (Google Sheets) failed: ${msg}`);
      console.error(`  ❌ Step 8 failed:`, err);
    }
  } else {
    console.log(`  ⚠️ Google Sheets not configured — skipping step 8`);
  }

  // ============================================================
  // Summary
  // ============================================================
  if (errors.length === 0) {
    console.log("✅ Morning radar completed");
  } else {
    console.error(
      `❌ Morning radar completed with errors (${errors.length} error(s))`,
    );
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
  }
}

// ──────────────────────────────────────────────
// Main — invoked when this script is run directly
// ──────────────────────────────────────────────

async function main(): Promise<void> {
  console.log("🚀 Morning Radar starting...");

  // 1. Initialize database
  const db = initDatabase();

  // 2. Create fetchers
  const fetchers: Fetcher[] = [
    new GdeltFetcher(),
    new GoogleNewsRssFetcher(),
  ];

  // 3. Create LLM classifiers
  const primaryApiKey = env.LLM_PRIMARY_PROVIDER === "gemini"
    ? env.GEMINI_API_KEY
    : env.DEEPSEEK_API_KEY;
  const fallbackApiKey = env.LLM_FALLBACK_PROVIDER === "gemini"
    ? env.GEMINI_API_KEY
    : env.DEEPSEEK_API_KEY;

  if (!primaryApiKey) {
    console.error("❌ Primary API key not configured — set GEMINI_API_KEY or DEEPSEEK_API_KEY in .env");
    process.exit(1);
  }

  const llmConfig = {
    provider: env.LLM_PRIMARY_PROVIDER,
    apiKey: primaryApiKey,
    fallbackProvider: env.LLM_FALLBACK_PROVIDER,
    fallbackApiKey: fallbackApiKey ?? "",
    maxRetries: 3,
  };

  const deepseekOptions = {
    apiUrl: `${env.DEEPSEEK_BASE_URL}/chat/completions`,
    model: env.DEEPSEEK_MODEL,
  };

  const primaryClassifier: LLMClassifier = env.LLM_PRIMARY_PROVIDER === "gemini"
    ? new GeminiClassifier(llmConfig)
    : new DeepSeekClassifier(llmConfig, deepseekOptions);

  const fallbackClassifier: LLMClassifier = env.LLM_FALLBACK_PROVIDER === "gemini"
    ? new GeminiClassifier({ ...llmConfig, apiKey: fallbackApiKey ?? "" })
    : new DeepSeekClassifier({ ...llmConfig, apiKey: fallbackApiKey ?? "" }, deepseekOptions);

  // 4. Initialize Google Sheets (nullable)
  const sheets = initSheetsClient();
  const spreadsheetId = sheets ? await getOrCreateSpreadsheet(sheets) : null;

  // 5. Run the pipeline
  await runMorningRadar(
    db,
    fetchers,
    primaryClassifier,
    fallbackClassifier,
    sheets,
    spreadsheetId,
  );

  // 6. Cleanup
  db.close();
  console.log("👋 Morning Radar finished");
}

main().catch((err) => {
  console.error("❌ Morning Radar failed:", err);
  process.exit(1);
});