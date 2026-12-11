import type Database from "better-sqlite3";
import type { RawNewsItem, ProcessingStatus } from "../data/models.js";
import type { RadarSignal } from "../../schemas/morning-radar/models.js";

/**
 * Repository for processed news items and radar signals.
 * All operations are synchronous (better-sqlite3 is synchronous by design).
 */

/**
 * Batch insert raw news items into the raw_news table.
 * Uses INSERT OR IGNORE to skip duplicates by URL.
 * Returns the number of newly inserted rows.
 */
export function saveRawNews(
  db: Database.Database,
  items: RawNewsItem[],
): number {
  if (items.length === 0) return 0;

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO raw_news (id, url, title, source, published_at, snippet, fetched_at, processing_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
  `);

  let count = 0;

  const insertMany = db.transaction((newsItems: RawNewsItem[]) => {
    for (const item of newsItems) {
      const result = stmt.run(
        item.id,
        item.url,
        item.title,
        item.source,
        item.publishedAt,
        item.snippet ?? null,
        item.fetchedAt,
      );
      if (result.changes > 0) {
        count++;
      }
    }
    return count;
  });

  return insertMany(items);
}

/**
 * Update the processing status of a raw news item.
 */
export function updateRawNewsStatus(
  db: Database.Database,
  id: string,
  status: ProcessingStatus,
): void {
  db.prepare(
    "UPDATE raw_news SET processing_status = ? WHERE id = ?",
  ).run(status, id);
}

/**
 * Save a radar signal to the radar_signals table.
 */
export function saveRadarSignal(
  db: Database.Database,
  signal: RadarSignal,
): void {
  db.prepare(`
    INSERT INTO radar_signals (id, raw_news_id, classification_json, impacts_json, rule_match_type, matched_rule_id, signal_score, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    signal.id,
    signal.rawNews.id,
    JSON.stringify(signal.classification),
    JSON.stringify(signal.impacts),
    signal.ruleMatchType,
    signal.matchedRuleId ?? null,
    null, // signal_score — not computed yet, reserved for future use
    signal.createdAt,
  );
}

/**
 * Check if a URL has already been processed (exists in raw_news).
 */
export function isUrlProcessed(
  db: Database.Database,
  url: string,
): boolean {
  const row = db
    .prepare("SELECT 1 FROM raw_news WHERE url = ?")
    .get(url) as { 1: number } | undefined;
  return row !== undefined;
}

/**
 * Get all processed URLs from the raw_news table.
 * Useful for deduplication across pipeline runs.
 */
export function getProcessedUrls(
  db: Database.Database,
): string[] {
  const rows = db
    .prepare("SELECT url FROM raw_news")
    .all() as { url: string }[];
  return rows.map((r) => r.url);
}

/**
 * Get recent radar signals within the specified number of days.
 * Returns signals ordered by created_at descending.
 */
export function getRecentSignals(
  db: Database.Database,
  days: number,
): RadarSignal[] {
  const cutoff = new Date(
    Date.now() - days * 24 * 60 * 60 * 1000,
  ).toISOString();

  const rows = db
    .prepare(
      "SELECT * FROM radar_signals WHERE created_at >= ? ORDER BY created_at DESC",
    )
    .all(cutoff) as Array<{
    id: string;
    raw_news_id: string;
    classification_json: string;
    impacts_json: string | null;
    rule_match_type: string;
    matched_rule_id: string | null;
    signal_score: number | null;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    rawNews: { id: row.raw_news_id } as RawNewsItem,
    classification: JSON.parse(row.classification_json),
    impacts: JSON.parse(row.impacts_json ?? "[]"),
    ruleMatchType: row.rule_match_type as RadarSignal["ruleMatchType"],
    matchedRuleId: row.matched_rule_id ?? undefined,
    createdAt: row.created_at,
  }));
}