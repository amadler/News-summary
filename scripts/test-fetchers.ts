/**
 * Manual test script for all fetchers.
 *
 * Run: npx tsx scripts/test-fetchers.ts
 *
 * Testuje każdy fetcher po kolei i wypisuje wyniki.
 * Aby przetestować tylko jeden, odkomentuj odpowiednią sekcję w main().
 */

import { JustJoinApiFetcher } from "../src/fetchers/justjoin-api.fetcher.js";
import { NoFluffJobsApiFetcher } from "../src/fetchers/nofluff-api.fetcher.js";
import { PracujPlApiFetcher } from "../src/fetchers/pracuj-pl.fetcher.js";
import { GdeltFetcher } from "../src/fetchers/gdelt.fetcher.js";
import { GoogleNewsRssFetcher } from "../src/fetchers/google-news-rss.fetcher.js";
import type { FetcherConfig } from "../src/fetchers/types.js";

// ─────────────────────────────────────────────────────────────
// Helper
// ─────────────────────────────────────────────────────────────

async function testFetcher(
  label: string,
  fetchFn: (config: FetcherConfig) => Promise<any[]>,
  config: FetcherConfig,
): Promise<void> {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`🔍  ${label}`);
  console.log(`${"=".repeat(60)}`);
  console.log(`   Config: ${JSON.stringify(config)}`);

  const start = Date.now();
  try {
    const items = await fetchFn(config);
    const elapsed = Date.now() - start;

    console.log(`   ✅  Status: OK (${elapsed}ms)`);
    console.log(`   📦  Items: ${items.length}`);

    if (items.length === 0) {
      console.log(`   ⚠️   Brak wyników — API może być niedostępne lub zwróciło pustą odpowiedź`);
      return;
    }

    // Show first 3 items
    const preview = items.slice(0, 3);
    preview.forEach((item, i) => {
      console.log(`\n   ── Item ${i + 1} ──`);
      console.log(`      Title:       ${item.title}`);
      console.log(`      Source:      ${item.source}`);
      console.log(`      URL:         ${item.url}`);
      console.log(`      Published:   ${item.publishedAt}`);
      console.log(`      Snippet:     ${(item.snippet ?? "(brak)").slice(0, 120)}`);
    });

    if (items.length > 3) {
      console.log(`   ... i ${items.length - 3} więcej`);
    }
  } catch (err) {
    const elapsed = Date.now() - start;
    console.log(`   ❌  Status: ERROR (${elapsed}ms)`);
    console.log(`   ${err instanceof Error ? err.message : String(err)}`);
  }
}

// ─────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const only = args[0]?.toLowerCase(); // optional filter: justjoin | nofluff | pracuj | gdelt | google

  console.log(`🧪  Fetcher Test Suite`);
  console.log(`   Użyj: npx tsx scripts/test-fetchers.ts [nazwa]`);
  console.log(`   Example: npx tsx scripts/test-fetchers.ts justjoin\n`);

  // ── 1. JustJoin.it API ─────────────────────────────────
  if (!only || only === "justjoin") {
    await testFetcher(
      "JustJoin.it API",
      (cfg) => new JustJoinApiFetcher().fetch(cfg),
      { query: "angular senior", maxItems: 3 },
    );
  }

  // ── 2. NoFluffJobs API ────────────────────────────────
  if (!only || only === "nofluff") {
    await testFetcher(
      "NoFluffJobs API",
      (cfg) => new NoFluffJobsApiFetcher().fetch(cfg),
      { query: "angular", maxItems: 3 },
    );
  }

  // ── 3. Pracuj.pl API ──────────────────────────────────
  if (!only || only === "pracuj") {
    await testFetcher(
      "Pracuj.pl API",
      (cfg) => new PracujPlApiFetcher().fetch(cfg),
      { query: "angular", maxItems: 3 },
    );
  }

  // ── 4. GDELT (istniejący) ─────────────────────────────
  if (!only || only === "gdelt") {
    await testFetcher(
      "GDELT Project API",
      (cfg) => new GdeltFetcher().fetch(cfg),
      { query: "" },
    );
  }

  // ── 5. Google News RSS (istniejący) ───────────────────
  if (!only || only === "google") {
    await testFetcher(
      "Google News RSS",
      (cfg) => new GoogleNewsRssFetcher().fetch(cfg),
      { query: "" },
    );
  }

  console.log(`\n${"=".repeat(60)}`);
  console.log(`🏁  Done`);
}

main().catch((err) => {
  console.error("❌ Fatal error:", err);
  process.exit(1);
});