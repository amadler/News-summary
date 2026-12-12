import type { RawNewsItem } from "../data/models.js";
import type { Fetcher, FetcherConfig } from "./types.js";
import { HttpFetcherEngine } from "./http-fetcher-engine.js";
import type { HttpFetcherEngineConfig } from "./http-fetcher-engine.js";
import { NoFluffApiMapper } from "./mappers/nofluff-api.mapper.js";

/**
 * Shared engine config for NoFluffJobs API.
 * Endpoint: POST https://nofluffjobs.com/api/search/posting
 * Required query params: salaryCurrency=PLN, salaryPeriod=month
 * Pagination: page-based (pageTo, pageSize=20)
 * Rate limit: 2s delay with ±30% jitter, 3 retries, User-Agent rotation
 */
const ENGINE_CONFIG: HttpFetcherEngineConfig = {
  baseUrl: "https://nofluffjobs.com/api/search/posting?salaryCurrency=PLN&salaryPeriod=month",
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  bodyTemplate: JSON.stringify({
    criteria: "",
    url: { searchParam: "{{query}}" },
    rawSearch: "{{query}}",
    pageSize: 20,
    withSalaryMatch: true,
  }),
  pagination: {
    type: "page",
    paramName: "pageTo",
    pageSizeParam: "pageSize",
    pageSize: 20,
    maxPages: 5, // max 100 offers
  },
  rateLimit: {
    delayMs: 2_000,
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
 * NoFluffJobs API Fetcher — thin wrapper combining HttpFetcherEngine + NoFluffApiMapper.
 *
 * Fetches job offers from NoFluffJobs' internal REST API.
 * Uses POST with JSON body containing the search query.
 * Pagination is page-based with configurable page size.
 */
export class NoFluffJobsApiFetcher implements Fetcher {
  private readonly engine: HttpFetcherEngine;
  private readonly mapper: NoFluffApiMapper;

  constructor() {
    this.engine = new HttpFetcherEngine(ENGINE_CONFIG);
    this.mapper = new NoFluffApiMapper();
  }

  async fetch(config: FetcherConfig): Promise<RawNewsItem[]> {
    return this.engine.fetch(config, this.mapper);
  }
}