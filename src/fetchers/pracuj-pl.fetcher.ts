import type { RawNewsItem } from "../data/models.js";
import type { Fetcher, FetcherConfig } from "./types.js";
import { HttpFetcherEngine } from "./http-fetcher-engine.js";
import type { HttpFetcherEngineConfig } from "./http-fetcher-engine.js";
import { PracujPlMapper } from "./mappers/pracuj-pl.mapper.js";

/**
 * Shared engine config for Pracuj.pl API.
 * Endpoint: GET https://massachusetts.pracuj.pl/recommendedJobOffers/listing/grouped
 * Pagination: offset-based (offset, limit=15)
 * Rate limit: 1.5s delay with ±30% jitter, 3 retries
 */
const ENGINE_CONFIG: HttpFetcherEngineConfig = {
  baseUrl: "https://massachusetts.pracuj.pl/recommendedJobOffers/listing/grouped",
  method: "GET",
  pagination: {
    type: "offset",
    paramName: "offset",
    pageSizeParam: "limit",
    pageSize: 15,
    maxPages: 7, // max ~105 offers
  },
  rateLimit: {
    delayMs: 1_500,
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
 * Pracuj.pl API Fetcher — thin wrapper combining HttpFetcherEngine + PracujPlMapper.
 *
 * Fetches job offers from Pracuj.pl's internal REST API.
 * Uses offset-based pagination with configurable page size.
 * The response is nested inside offerGroupPage.singleOfferGroups[].offers[].
 */
export class PracujPlApiFetcher implements Fetcher {
  private readonly engine: HttpFetcherEngine;
  private readonly mapper: PracujPlMapper;

  constructor() {
    this.engine = new HttpFetcherEngine(ENGINE_CONFIG);
    this.mapper = new PracujPlMapper();
  }

  async fetch(config: FetcherConfig): Promise<RawNewsItem[]> {
    return this.engine.fetch(config, this.mapper);
  }
}