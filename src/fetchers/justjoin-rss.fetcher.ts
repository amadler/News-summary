import { v4 as uuidv4 } from "uuid";
import Parser from "rss-parser";
import type { RawNewsItem } from "../data/models.js";
import type { Fetcher } from "./types.js";

type CustomFeed = Record<string, unknown>;
type CustomItem = {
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

const JUSTJOIN_RSS_URL = "https://justjoin.it/rss";

/**
 * JustJoin.it RSS Fetcher — pobiera oferty pracy z justjoin.it RSS.
 *
 * Używa `rss-parser` do parsowania kanału RSS.
 * Każda oferta ma tytuł, link, opis (snippet) i datę publikacji.
 */
export class JustJoinRssFetcher implements Fetcher {
  async fetch(_query: string): Promise<RawNewsItem[]> {
    const results: RawNewsItem[] = [];
    const now = new Date().toISOString();

    try {
      const feed = await parser.parseURL(JUSTJOIN_RSS_URL);

      if (!feed.items || feed.items.length === 0) {
        return results;
      }

      for (const item of feed.items) {
        if (!item.title || !item.link) {
          continue;
        }

        results.push({
          id: uuidv4(),
          source: "justjoin_rss",
          title: item.title,
          url: item.link,
          publishedAt: item.isoDate ?? item.pubDate ?? now,
          snippet: item.contentSnippet ?? item.content ?? "",
          query: "angular senior frontend",
          fetchedAt: now,
        });
      }
    } catch (err) {
      console.error(
        `[JustJoinRssFetcher] Error fetching ${JUSTJOIN_RSS_URL}:`,
        err
      );
    }

    return results;
  }
}
