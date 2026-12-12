import type { RawNewsItem } from "../data/models.js";
import type { FetcherConfig } from "./types.js";
import type { ResponseMapper } from "./mappers/response-mapper.types.js";

// ── Types ────────────────────────────────────────────────

export type HttpMethod = "GET" | "POST";

type PageParam = number | string | null;

export type PaginationStrategy =
  | { type: "offset"; paramName: string; pageSizeParam: string; pageSize: number; maxPages?: number }
  | { type: "page"; paramName: string; pageSizeParam: string; pageSize: number; maxPages?: number }
  | { type: "cursor"; paramName: string; maxPages?: number };

export interface RateLimitConfig {
  delayMs: number;
  jitter?: number;
  maxRetries?: number;
  userAgents: string[];
}

export interface HttpFetcherEngineConfig {
  baseUrl: string;
  method: HttpMethod;
  headers?: Record<string, string>;
  bodyTemplate?: string;
  pagination: PaginationStrategy;
  queryParam?: string;
  rateLimit: RateLimitConfig;
  timeoutMs?: number;
  formatQuery?: (query: string) => string;
}

// ── Helpers ──────────────────────────────────────────────

const DEFAULT_USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
];

function jitterDelay(baseMs: number, jitterFraction: number): number {
  const min = baseMs * (1 - jitterFraction);
  const max = baseMs * (1 + jitterFraction);
  // eslint-disable-next-line sonarjs/pseudo-random
  return Math.floor(Math.random() * (max - min + 1) + min);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── HttpFetcherEngine ────────────────────────────────────

export class HttpFetcherEngine {
  private readonly config: HttpFetcherEngineConfig;
  private readonly timeoutMs: number;

  constructor(config: HttpFetcherEngineConfig) {
    this.config = config;
    this.timeoutMs = config.timeoutMs ?? 15_000;
  }

  async fetch(
    fetchConfig: FetcherConfig,
    mapper: ResponseMapper,
  ): Promise<RawNewsItem[]> {
    const allItems: RawNewsItem[] = [];
    const maxItems = fetchConfig.maxItems ?? 0;
    let _pageIndex = 0;
    let nextPage: number | string | null = this.getInitialPageParam();

    while (nextPage !== null) {
      if (this.shouldStop(allItems.length, maxItems, _pageIndex)) break;

      await this.applyRateLimit(_pageIndex);

      const result = await this.fetchPage(fetchConfig, mapper, { nextPage, pageIndex: _pageIndex, maxItems, currentCount: allItems.length });
      if (result === null) break;

      allItems.push(...result.items);
      nextPage = result.nextPage;
      _pageIndex++;
    }

    return allItems;
  }

  private shouldStop(
    currentCount: number,
    maxItems: number,
    pageIndex: number,
  ): boolean {
    if (maxItems > 0 && currentCount >= maxItems) return true;
    const maxPages = this.config.pagination.maxPages;
    if (maxPages !== undefined && pageIndex >= maxPages) return true;
    return false;
  }

  private async applyRateLimit(pageIndex: number): Promise<void> {
    if (pageIndex <= 0) return;
    const jitter = this.config.rateLimit.jitter ?? 0.3;
    const delay = jitterDelay(this.config.rateLimit.delayMs, jitter);
    await sleep(delay);
  }

  private async fetchPage(
    fetchConfig: FetcherConfig,
    mapper: ResponseMapper,
    pageState: { nextPage: PageParam; pageIndex: number; maxItems: number; currentCount: number },
  ): Promise<{ items: RawNewsItem[]; nextPage: PageParam } | null> {
    const url = this.buildUrl(fetchConfig.query, pageState.nextPage);
    const body = this.buildBody(fetchConfig.query);

    try {
      const rawJson = await this.fetchWithRetry(url, body);
      if (rawJson === null) return null;

      const items = mapper.extractItems(rawJson);
      const remaining = pageState.maxItems > 0 ? pageState.maxItems - pageState.currentCount : items.length;
      const pageItems = items.slice(0, remaining > 0 ? remaining : items.length);

      const mappedItems: RawNewsItem[] = [];
      for (const item of pageItems) {
        mappedItems.push(mapper.mapToRawNewsItem(item, fetchConfig.query));
      }

      const next = mapper.extractNextPage
        ? mapper.extractNextPage(rawJson)
        : this.computeNextPage(pageState.nextPage, pageState.pageIndex);

      return { items: mappedItems, nextPage: next };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[HttpFetcherEngine] Page ${pageState.pageIndex} error: ${msg}`);
      return null;
    }
  }

  // ── URL building ───────────────────────────────────────

  private buildUrl(query: string, pageParam: PageParam): string {
    const url = new URL(this.config.baseUrl);

    if (this.config.queryParam && query) {
      const formatted = this.config.formatQuery
        ? this.config.formatQuery(query)
        : query;
      url.searchParams.set(this.config.queryParam, formatted);
    }

    if (pageParam !== null) {
      const strategy = this.config.pagination;
      url.searchParams.set(strategy.paramName, String(pageParam));
      if (strategy.type === "offset" || strategy.type === "page") {
        url.searchParams.set(strategy.pageSizeParam, String(strategy.pageSize));
      }
    }

    return url.toString();
  }

  private buildBody(query: string): string | undefined {
    if (!this.config.bodyTemplate) return undefined;
    return this.config.bodyTemplate.replace(/\{\{query\}\}/g, query);
  }

  // eslint-disable-next-line sonarjs/function-return-type
  private getInitialPageParam(): PageParam {
    const strategy = this.config.pagination;
    if (strategy.type === "offset") return 0;
    if (strategy.type === "page") return 1;
    if (strategy.type === "cursor") return "";
    return null;
  }

  // eslint-disable-next-line sonarjs/function-return-type
  private computeNextPage(
    current: PageParam,
    _pageIndex: number,
  ): PageParam {
    const strategy = this.config.pagination;
    if (strategy.type === "offset") {
      return (current as number) + strategy.pageSize;
    }
    if (strategy.type === "page") {
      return (current as number) + 1;
    }
    return null;
  }

  // ── HTTP fetch with retry ──────────────────────────────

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
      const result = await this.attemptFetch(url, body, { attempt, maxRetries, userAgents });
      if (result === "retry") {
        lastError = new Error("Retry needed");
        continue;
      }
      if (result === "abort") {
        return null;
      }
      return result;
    }

    console.error(
      `[HttpFetcherEngine] All ${maxRetries + 1} attempts failed. Last error: ${lastError?.message}`,
    );
    return null;
  }

  private async attemptFetch(
    url: string,
    body: string | undefined,
    retryState: { attempt: number; maxRetries: number; userAgents: string[] },
  ): Promise<unknown | "retry" | "abort"> {
    const { attempt, maxRetries, userAgents } = retryState;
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

      if (response.status === 429) {
        return this.handleRateLimit(response, attempt, maxRetries);
      }

      console.error(
        `[HttpFetcherEngine] HTTP ${response.status} on attempt ${attempt + 1}/${maxRetries + 1} — not retrying`,
      );
      return "abort";
    } catch (err) {
      clearTimeout(timeout);
      return this.handleFetchError(err, attempt, maxRetries);
    }
  }

  private async handleRateLimit(
    response: Response,
    attempt: number,
    maxRetries: number,
  ): Promise<"retry"> {
    const retryAfter = response.headers.get("Retry-After");
    const waitMs = retryAfter
      ? parseInt(retryAfter, 10) * 1000
      : Math.pow(2, attempt) * 1000;

    console.warn(
      `[HttpFetcherEngine] 429 on attempt ${attempt + 1}/${maxRetries + 1}, waiting ${waitMs}ms`,
    );
    await sleep(waitMs);
    return "retry";
  }

  private async handleFetchError(
    err: unknown,
    attempt: number,
    maxRetries: number,
  ): Promise<"retry" | "abort"> {
    let lastError: Error;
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
      return "retry";
    }

    return "abort";
  }
}