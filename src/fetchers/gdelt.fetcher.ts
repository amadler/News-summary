import { v4 as uuidv4 } from "uuid";
import type { RawNewsItem } from "../data/models.js";
import { getGdeltUrl } from "../config/queries.js";
import type { Fetcher, FetcherConfig } from "./types.js";
import type { UsageTracker } from "../usage/tracker.js";

/**
 * GDELT Fetcher — pobiera newsy z GDELT Project API.
 *
 * GDELT API: https://api.gdeltproject.org/api/v2/doc/doc
 * Używa native fetch (Node 22+).
 */
export class GdeltFetcher implements Fetcher {
  private readonly timeoutMs: number;
  private readonly usageTracker?: UsageTracker;

  constructor(timeoutMs = 15_000, usageTracker?: UsageTracker) {
    this.timeoutMs = timeoutMs;
    this.usageTracker = usageTracker;
  }

  /**
   * Fetchuje newsy z GDELT API.
   * @param _config Ignorowane — GDELT używa predefiniowanego zapytania z configu.
   */
  async fetch(_config: FetcherConfig): Promise<RawNewsItem[]> {
    const url = getGdeltUrl();
    const startTime = Date.now();
    // TODO: co robi AbortController??
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
      });


      const durationMs = Date.now() - startTime;

      if (!response.ok) {
        console.error(
          `[GdeltFetcher] HTTP ${response.status} ${response.statusText}`
        );
        this.usageTracker?.record({
          service: "gdelt",
          operation: "fetch",
          httpStatus: response.status,
          durationMs,
        });
        return [];
      }

      const text = await response.text();
      let data: GdeltResponse;
      try {
        data = JSON.parse(text) as GdeltResponse;
      } catch {
        console.error(
          `[GdeltFetcher] Invalid JSON response. First 500 chars: ${text.slice(0, 500)}`,
        );
        this.usageTracker?.record({
          service: "gdelt",
          operation: "fetch",
          httpStatus: response.status,
          error: "Invalid JSON response",
          durationMs,
        });
        return [];
      }

      if (!data.articles || !Array.isArray(data.articles)) {
        console.warn("[GdeltFetcher] Unexpected response format — no articles array");
        this.usageTracker?.record({
          service: "gdelt",
          operation: "fetch",
          httpStatus: response.status,
          durationMs,
        });
        return [];
      }

      this.usageTracker?.record({
        service: "gdelt",
        operation: "fetch",
        httpStatus: response.status,
        durationMs,
      });

      const now = new Date().toISOString();

      return data.articles.map((article) =>
        mapGdeltArticle(article, now)
      );
    } catch (err) {
      const durationMs = Date.now() - startTime;
      if (err instanceof DOMException && err.name === "AbortError") {
        console.error("[GdeltFetcher] Request timed out");
        this.usageTracker?.record({
          service: "gdelt",
          operation: "fetch",
          error: "Request timed out",
          durationMs,
        });
      } else {
        console.error("[GdeltFetcher] Fetch error:", err);
        this.usageTracker?.record({
          service: "gdelt",
          operation: "fetch",
          error: err instanceof Error ? err.message : String(err),
          durationMs,
        });
      }
      return [];
    }
    finally {
      clearTimeout(timeout);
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
