import { v4 as uuidv4 } from "uuid";
import type { RawNewsItem } from "../data/models.js";
import { getGdeltUrl } from "../config/queries.js";
import type { Fetcher, FetcherConfig } from "./types.js";
import type { UsageTracker } from "../usage/tracker.js";

/**
 * GDELT Fetcher — pobiera newsy z GDELT Project API.
 */
export class GdeltFetcher implements Fetcher {
  private readonly timeoutMs: number;
  private readonly usageTracker?: UsageTracker;

  constructor(timeoutMs = 15_000, usageTracker?: UsageTracker) {
    this.timeoutMs = timeoutMs;
    this.usageTracker = usageTracker;
  }

  async fetch(_config: FetcherConfig): Promise<RawNewsItem[]> {
    const url = getGdeltUrl();
    const startTime = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.makeRequest(url, controller);
      const durationMs = Date.now() - startTime;

      if (!response.ok) {
        this.handleHttpError(response, durationMs);
        return [];
      }

      return await this.parseResponse(response, durationMs);
    } catch (err) {
      const durationMs = Date.now() - startTime;
      this.handleFetchError(err, durationMs);
      return [];
    } finally {
      clearTimeout(timeout);
    }
  }

  private async makeRequest(
    url: string,
    controller: AbortController,
  ): Promise<Response> {
    return fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
    });
  }

  private handleHttpError(response: Response, durationMs: number): void {
    console.error(`[GdeltFetcher] HTTP ${response.status} ${response.statusText}`);
    this.usageTracker?.record({
      service: "gdelt",
      operation: "fetch",
      httpStatus: response.status,
      durationMs,
    });
  }

  private async parseResponse(
    response: Response,
    durationMs: number,
  ): Promise<RawNewsItem[]> {
    const text = await response.text();
    let data: GdeltResponse;
    try {
      data = JSON.parse(text) as GdeltResponse;
    } catch {
      console.error(`[GdeltFetcher] Invalid JSON response. First 500 chars: ${text.slice(0, 500)}`);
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
    return data.articles.map((article) => mapGdeltArticle(article, now));
  }

  private handleFetchError(err: unknown, durationMs: number): void {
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
  }
}

// ── Typy odpowiedzi GDELT API ──────────────────────────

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

// ── Mapowanie ──────────────────────────────────────────

function mapGdeltArticle(
  article: GdeltArticle,
  fetchedAt: string,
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