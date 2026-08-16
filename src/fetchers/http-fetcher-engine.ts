import type { RawNewsItem } from "../data/models.js";
import type { FetcherConfig } from "./types.js";
import type { ResponseMapper } from "./mappers/response-mapper.types.js";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export type HttpMethod = "GET" | "POST";

export type PaginationStrategy =
  | { type: "offset"; paramName: string; pageSizeParam: string; pageSize: number; maxPages?: number }
  | { type: "page"; paramName: string; pageSizeParam: string; pageSize: number; maxPages?: number }
  | { type: "cursor"; paramName: string; maxPages?: number };

export interface RateLimitConfig {
  /** Base delay between requests in milliseconds. */
  delayMs: number;
  /** Jitter fraction (e.g. 0.3 = ±30%). Default: 0.3. */
  jitter?: number;
  /** Max retries on 429 or network error. Default: 3. */
  maxRetries?: number;
  /** User-Agent strings to rotate on retry. */
  userAgents: string[];
}

export interface HttpFetcherEngineConfig {
  /** Base URL for the API endpoint. */
  baseUrl: string;
  /** HTTP method: GET or POST. */
  method: HttpMethod;
  /** Optional request headers (merged with defaults). */
  headers?: Record<string, string>;
  /** Optional POST body template. Can use {{query}} placeholder. */
  bodyTemplate?: string;
  /** Pagination strategy. */
  pagination: PaginationStrategy;
  /** Query parameter name for the search query (e.g. "skills", "searchParam"). */
  queryParam?: string;
  /** Rate limiting configuration. */
  rateLimit: RateLimitConfig;
  /** Request timeout in milliseconds. Default: 15000. */
  timeoutMs?: number;
  /** Optional: format function for the query param value (e.g. encodeURIComponent). */
  formatQuery?: (query: string) => string;
}

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

const DEFAULT_USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
];

/**
 * Generate a random delay with jitter: delay * (1 ± jitter).
 */
function jitterDelay(baseMs: number, jitterFraction: number): number {
  const min = baseMs * (1 - jitterFraction);
  const max = baseMs * (1 + jitterFraction);
  return Math.floor(Math.random() * (max - min + 1) + min);
}

/**
 * Sleep for a given number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─────────────────────────────────────────────────────────────
// HttpFetcherEngine
// ─────────────────────────────────────────────────────────────

/**
 * Generic HTTP scraper engine that handles pagination, rate limiting,
 * retry with exponential backoff, User-Agent rotation, and timeout.
 *
 * Usage:
 * ```ts
 * const engine = new HttpFetcherEngine({
 *   baseUrl: "https://justjoin.it/api/...",
 *   method: "GET",
 *   pagination: { type: "offset", paramName: "from", pageSizeParam: "itemsCount", pageSize: 100 },
 *   rateLimit: { delayMs: 1000, userAgents: [...] },
 * });
 *
 * const items = await engine.fetch({ query: "angular", maxItems: 20 }, mapper);
 * ```
 */
export class HttpFetcherEngine {
  private readonly config: HttpFetcherEngineConfig;
  private readonly timeoutMs: number;

  constructor(config: HttpFetcherEngineConfig) {
    this.config = config;
    this.timeoutMs = config.timeoutMs ?? 15_000;
  }

  /**
   * Fetch all items from the paginated API, using the provided mapper
   * to extract and map items from each response page.
   *
   * @param fetchConfig — the user's fetch config (query, filters, maxItems)
   * @param mapper — the portal-specific ResponseMapper
   * @returns array of RawNewsItem
   */
  async fetch(
    fetchConfig: FetcherConfig,
    mapper: ResponseMapper,
  ): Promise<RawNewsItem[]> {
    const allItems: RawNewsItem[] = [];
    const maxItems = fetchConfig.maxItems ?? 0;
    let pageIndex = 0;
    let nextPage: number | string | null = this.getInitialPageParam();

    while (nextPage !== null) {
      // Check early termination
      if (maxItems > 0 && allItems.length >= maxItems) {
        break;
      }

      // Check max pages
      const maxPages = this.config.pagination.maxPages;
      if (maxPages !== undefined && pageIndex >= maxPages) {
        break;
      }

      // Rate limiting delay (skip on first request)
      if (pageIndex > 0) {
        const jitter = this.config.rateLimit.jitter ?? 0.3;
        const delay = jitterDelay(this.config.rateLimit.delayMs, jitter);
        await sleep(delay);
      }

      // Build URL and fetch
      const url = this.buildUrl(fetchConfig.query, nextPage);
      const body = this.buildBody(fetchConfig.query);

      try {
        const rawJson = await this.fetchWithRetry(url, body);
        if (rawJson === null) {
          // Fatal error after all retries
          break;
        }

        // Extract items from this page
        const items = mapper.extractItems(rawJson);
        const remaining = maxItems > 0 ? maxItems - allItems.length : items.length;
        const pageItems = items.slice(0, remaining > 0 ? remaining : items.length);

        for (const item of pageItems) {
          allItems.push(mapper.mapToRawNewsItem(item, fetchConfig.query));
        }

        // Get next page
        if (mapper.extractNextPage) {
          nextPage = mapper.extractNextPage(rawJson);
        } else {
          nextPage = this.computeNextPage(nextPage, pageIndex);
        }

        pageIndex++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[HttpFetcherEngine] Page ${pageIndex} error: ${msg}`);
        // Per-page error — don't block other pages
        break;
      }
    }

    return allItems;
  }

  // ── Private: URL building ────────────────────────────────

  /**
   * Build the URL for a given page/index.
   */
  private buildUrl(query: string, pageParam: number | string | null): string {
    const url = new URL(this.config.baseUrl);

    // Add query parameter if configured
    if (this.config.queryParam && query) {
      const formatted = this.config.formatQuery
        ? this.config.formatQuery(query)
        : query;
      url.searchParams.set(this.config.queryParam, formatted);
    }

    // Add pagination parameters
    if (pageParam !== null) {
      const strategy = this.config.pagination;
      if (strategy.type === "offset") {
        url.searchParams.set(strategy.paramName, String(pageParam));
        url.searchParams.set(strategy.pageSizeParam, String(strategy.pageSize));
      } else if (strategy.type === "page") {
        url.searchParams.set(strategy.paramName, String(pageParam));
        url.searchParams.set(strategy.pageSizeParam, String(strategy.pageSize));
      } else if (strategy.type === "cursor") {
        url.searchParams.set(strategy.paramName, String(pageParam));
      }
    }

    return url.toString();
  }

  /**
   * Build the POST body if a bodyTemplate is configured.
   */
  private buildBody(query: string): string | undefined {
    if (!this.config.bodyTemplate) return undefined;
    return this.config.bodyTemplate.replace(/\{\{query\}\}/g, query);
  }

  /**
   * Get the initial page parameter value.
   */
  private getInitialPageParam(): number | string | null {
    const strategy = this.config.pagination;
    if (strategy.type === "offset") return 0;
    if (strategy.type === "page") return 1;
    if (strategy.type === "cursor") return "";
    return null;
  }

  /**
   * Compute the next page parameter for strategies that don't provide
   * extractNextPage (simple incremental pagination).
   */
  private computeNextPage(
    current: number | string | null,
    pageIndex: number,
  ): number | string | null {
    const strategy = this.config.pagination;
    if (strategy.type === "offset") {
      const next = (current as number) + strategy.pageSize;
      return next;
    }
    if (strategy.type === "page") {
      const next = (current as number) + 1;
      return next;
    }
    // cursor — no auto-increment, requires extractNextPage
    return null;
  }

  // ── Private: HTTP fetch with retry ────────────────────────

  /**
   * Fetch with retry logic: exponential backoff, User-Agent rotation,
   * and 429 handling.
   *
   * Returns the parsed JSON on success, or null if all retries failed.
   */
  private async fetchWithRetry(
    url: string,
    body?: string,
  ): Promise<unknown | null> {
    const maxRetries = this.config.rateLimit.maxRetries ?? 3;
    const userAgents =
      this.config.rateLimit.userAgents.length > 0
        ? this.config.rateLimit.userAgents
        : DEFAULT_USER_AGENTS;

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const ua = userAgents[attempt % userAgents.length];
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const headers: Record<string, string> = {
          "User-Agent": ua,
          Accept: "application/json",
          ...this.config.headers,
        };

        if (body) {
          headers["Content-Type"] = "application/json";
        }

        const response = await fetch(url, {
          method: this.config.method,
          headers,
          body,
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (response.ok) {
          return (await response.json()) as unknown;
        }

        // Handle 429 Too Many Requests
        if (response.status === 429) {
          const retryAfter = response.headers.get("Retry-After");
          const waitMs = retryAfter
            ? parseInt(retryAfter, 10) * 1000
            : Math.pow(2, attempt) * 1000;

          console.warn(
            `[HttpFetcherEngine] 429 on attempt ${attempt + 1}/${maxRetries + 1}, waiting ${waitMs}ms`,
          );
          clearTimeout(timeout);
          await sleep(waitMs);
          lastError = new Error(`HTTP 429: Too Many Requests`);
          continue;
        }

        // Non-retryable HTTP error
        clearTimeout(timeout);
        console.error(
          `[HttpFetcherEngine] HTTP ${response.status} on attempt ${attempt + 1}/${maxRetries + 1} — not retrying`,
        );
        return null;
      } catch (err) {
        clearTimeout(timeout);

        if (err instanceof DOMException && err.name === "AbortError") {
          lastError = new Error(`Request timed out after ${this.timeoutMs}ms`);
        } else {
          lastError = err instanceof Error ? err : new Error(String(err));
        }

        if (attempt < maxRetries) {
          const backoffMs = Math.pow(2, attempt) * 1000;
          console.warn(
            `[HttpFetcherEngine] Attempt ${attempt + 1}/${maxRetries + 1} failed: ${lastError.message}. Retrying in ${backoffMs}ms`,
          );
          await sleep(backoffMs);
        }
      }
    }

    // All retries exhausted
    console.error(
      `[HttpFetcherEngine] All ${maxRetries + 1} attempts failed. Last error: ${lastError?.message}`,
    );
    return null;
  }
}