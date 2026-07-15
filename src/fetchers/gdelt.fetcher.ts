import { v4 as uuidv4 } from "uuid";
import type { RawNewsItem } from "../data/models.js";
import { getGdeltUrl } from "../config/queries.js";
import type { Fetcher } from "./types.js";

/**
 * GDELT Fetcher — pobiera newsy z GDELT Project API.
 *
 * GDELT API: https://api.gdeltproject.org/api/v2/doc/doc
 * Używa native fetch (Node 22+).
 */
export class GdeltFetcher implements Fetcher {
  private readonly timeoutMs: number;

  constructor(timeoutMs = 15_000) {
    this.timeoutMs = timeoutMs;
  }

  /**
   * Fetchuje newsy z GDELT API.
   * @param _query Ignorowane — GDELT używa predefiniowanego zapytania z configu.
   */
  async fetch(_query: string): Promise<RawNewsItem[]> {
    const url = getGdeltUrl();

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!response.ok) {
        console.error(
          `[GdeltFetcher] HTTP ${response.status} ${response.statusText}`
        );
        return [];
      }

      const data = (await response.json()) as GdeltResponse;

      if (!data.articles || !Array.isArray(data.articles)) {
        console.warn("[GdeltFetcher] Unexpected response format — no articles array");
        return [];
      }

      const now = new Date().toISOString();

      return data.articles.map((article) =>
        mapGdeltArticle(article, now)
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        console.error("[GdeltFetcher] Request timed out");
      } else {
        console.error("[GdeltFetcher] Fetch error:", err);
      }
      return [];
    }
  }
}

// ──────────────────────────────────────────────
// Typy odpowiedzi GDELT API
// ──────────────────────────────────────────────

interface GdeltArticle {
  title: string;
  url: string;
  snippet?: string;
  publishedAt?: string;
  sourcecountry?: string;
  domain?: string;
}

interface GdeltResponse {
  articles?: GdeltArticle[];
  total?: number;
}

// ──────────────────────────────────────────────
// Mapowanie
// ──────────────────────────────────────────────

function mapGdeltArticle(
  article: GdeltArticle,
  fetchedAt: string
): RawNewsItem {
  return {
    id: uuidv4(),
    source: "gdelt",
    title: article.title,
    url: article.url,
    publishedAt: article.publishedAt ?? fetchedAt,
    snippet: article.snippet,
    query: "combined_gdelt",
    fetchedAt,
  };
}
