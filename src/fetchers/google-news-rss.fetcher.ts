import { v4 as uuidv4 } from "uuid";
import Parser from "rss-parser";
import type { RawNewsItem } from "../data/models.js";
import { getGoogleNewsUrls } from "../config/queries.js";
import type { Fetcher, FetcherConfig } from "./types.js";
import type { UsageTracker } from "../usage/tracker.js";

type CustomFeed = Record<string, unknown>;
type CustomItem = {
  title?: string;
  link?: string;
  pubDate?: string;
  contentSnippet?: string;
  isoDate?: string;
};

const parser = new Parser<CustomFeed, CustomItem>({
  timeout: 15_000,
  headers: {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  },
});

/**
 * Google News RSS Fetcher — pobiera newsy z Google News RSS.
 */
export class GoogleNewsRssFetcher implements Fetcher {
  private readonly usageTracker?: UsageTracker;

  constructor(timeoutMs?: number, usageTracker?: UsageTracker) {
    this.usageTracker = usageTracker;
  }

  async fetch(_config: FetcherConfig): Promise<RawNewsItem[]> {
    const urls = getGoogleNewsUrls();
    const results: RawNewsItem[] = [];
    const now = new Date().toISOString();

    for (const url of urls) {
      const items = await this.fetchSingleUrl(url, now);
      results.push(...items);
    }

    return results;
  }

  private async fetchSingleUrl(
    url: string,
    now: string,
  ): Promise<RawNewsItem[]> {
    const startTime = Date.now();
    try {
      const feed = await parser.parseURL(url);
      const durationMs = Date.now() - startTime;

      this.usageTracker?.record({
        service: "google_news_rss",
        operation: "fetch",
        durationMs,
      });

      if (!feed.items || feed.items.length === 0) {
        return [];
      }

      return this.mapFeedItems(feed.items, url, now);
    } catch (err) {
      const durationMs = Date.now() - startTime;
      console.error(`[GoogleNewsRssFetcher] Error fetching ${url}:`, err);
      this.usageTracker?.record({
        service: "google_news_rss",
        operation: "fetch",
        error: err instanceof Error ? err.message : String(err),
        durationMs,
      });
      return [];
    }
  }

  private mapFeedItems(
    items: CustomItem[],
    url: string,
    now: string,
  ): RawNewsItem[] {
    const results: RawNewsItem[] = [];
    for (const item of items) {
      if (!item.title || !item.link) {
        continue;
      }
      results.push({
        id: uuidv4(),
        source: "google_news_rss",
        title: item.title,
        url: item.link,
        publishedAt: item.isoDate ?? item.pubDate ?? now,
        snippet: item.contentSnippet,
        query: extractQueryFromUrl(url),
        fetchedAt: now,
      });
    }
    return results;
  }
}

/**
 * Wyciąga frazę zapytania z URL-a Google News RSS.
 */
function extractQueryFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.searchParams.get("q") ?? "unknown";
  } catch {
    return "unknown";
  }
}