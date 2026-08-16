import type { RawNewsItem } from "../data/models.js";
import type { Fetcher, FetcherConfig } from "./types.js";
import { HttpFetcherEngine } from "./http-fetcher-engine.js";
import type { HttpFetcherEngineConfig } from "./http-fetcher-engine.js";
import { JustJoinApiMapper } from "./mappers/justjoin-api.mapper.js";

/**
 * Shared engine config for JustJoin.it API.
 * Endpoint: GET https://justjoin.it/api/candidate-api/offers
 * Pagination: offset-based (from, itemsCount=100)
 * Rate limit: 1s delay with ±30% jitter, 3 retries, User-Agent rotation
 */
const ENGINE_CONFIG: HttpFetcherEngineConfig = {
  baseUrl: "https://justjoin.it/api/candidate-api/offers",
  method: "GET",
  queryParam: "skills",
  formatQuery: (q: string) => q,
  pagination: {
    type: "offset",
    paramName: "from",
    pageSizeParam: "itemsCount",
    pageSize: 100,
    maxPages: 3, // max 300 offers
  },
  rateLimit: {
    delayMs: 1_000,
    jitter: 0.3,
    maxRetries: 3,
    userAgents: [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    ],
  },
  timeoutMs: 15_000,
};

/**
 * JustJoin.it API Fetcher — thin wrapper combining HttpFetcherEngine + JustJoinApiMapper.
 *
 * Fetches job offers from JustJoin.it's internal REST API.
 * Supports skills filtering via the `query` field in FetcherConfig.
 * Uses offset-based pagination with configurable page size.
 */
export class JustJoinApiFetcher implements Fetcher {
  private readonly engine: HttpFetcherEngine;
  private readonly mapper: JustJoinApiMapper;

  constructor() {
    this.engine = new HttpFetcherEngine(ENGINE_CONFIG);
    this.mapper = new JustJoinApiMapper();
  }

  async fetch(config: FetcherConfig): Promise<RawNewsItem[]> {
    return this.engine.fetch(config, this.mapper);
  }
}