# ADR 0004: HTTP Scraper Engine with Pluggable Mappers

## Status
Accepted

## Context
The Morning Radar pipeline needs to support job listing scraping from multiple Polish job portals:
- JustJoin.it (internal REST API: `GET /api/candidate-api/offers`)
- NoFluffJobs (internal REST API: `POST /api/search/posting`)
- Pracuj.pl (internal REST API: `GET /massachusetts.pracuj.pl/recommendedJobOffers/listing/grouped`)

All three portals are SPAs with internal JSON APIs — no Playwright or browser automation is needed. However, each portal has:
- Different API endpoints and authentication patterns
- Different pagination strategies (offset, page number)
- Different JSON response structures
- Different rate limiting sensitivity

The existing `Fetcher` interface (`fetch(query: string): Promise<RawNewsItem[]>`) is too simple:
- `query: string` cannot express filters (skills, experience level, location)
- No pagination support
- No rate limiting or retry logic
- Each fetcher duplicates HTTP handling code

## Decision
We will build a **two-layer architecture** inside `src/fetchers/`:

### Layer 1: HttpFetcherEngine (generic engine)
A reusable HTTP scraper engine that handles:
- **Pagination** — configurable strategies: offset (`?from=N&itemsCount=M`), page (`?page=N&pageSize=M`), cursor
- **Rate limiting** — configurable delay between requests, ±jitter, exponential backoff on 429
- **Retry** — configurable max retries with User-Agent rotation
- **Error handling** — per-request errors don't block other pages or other fetchers
- **Timeout** — configurable per-portal

### Layer 2: ResponseMapper (per portal)
A separate class per portal that:
- Extracts the items array from the portal-specific JSON structure
- Maps each item to `RawNewsItem`
- Handles portal-specific quirks (salary formats, location strings, skill lists)

### Contract: FetcherConfig
The pipeline passes a richer config object instead of a plain string:

```typescript
interface FetcherConfig {
  query: string;
  filters?: Record<string, string>;
  maxItems?: number;
}

interface Fetcher {
  fetch(config: FetcherConfig): Promise<RawNewsItem[]>;
}
```

### Placement
The scraper engine lives inside `morning-radar` (`src/fetchers/`).
When the number of supported portals exceeds 5, it should be extracted to a separate npm package.

### Key design decisions:
1. **No Playwright** — all three portals have JSON APIs, plain HTTP is sufficient
2. **Separate mapper classes** — cleaner separation, easier to test, easier to add new portals
3. **Pipeline passes query + filters** — schema decides what goes to which fetcher
4. **Partial failure** — each fetcher runs independently via `Promise.allSettled`, errors collected but don't block
5. **Deduplication is a pipeline step** — not a fetcher concern. Existing `DeduplicateStep` handles cross-portal dedup

## Consequences

### Positive
- Adding a new portal = new mapper class + new fetcher wrapper, no changes to engine
- Rate limiting and retry logic is centralized, not duplicated per portal
- Pagination strategies are reusable across portals
- Easy to test: engine tests + mapper tests are independent
- Future extraction to separate package is straightforward

### Negative
- More files than a single monolithic fetcher per portal
- Engine abstraction may need adjustment for portals with unusual API patterns
- Initial development cost to build the engine

### Risks
- Portal API changes — mitigated by mapper isolation and health monitoring
- Rate limiting escalates — mitigated by conservative defaults (1s delay, jitter, User-Agent rotation)
- Some future portal may need Playwright — engine can be extended with a `BrowserFetcherEngine` variant

## Alternatives Considered

### Monolithic fetcher per portal
Each portal has its own fetcher with duplicated HTTP/pagination/retry code.
Rejected because: violates DRY, harder to maintain with 5+ portals.

### Config-driven scraping (YAML/JSON selectors)
A generic scraper configured by CSS selectors or JSON paths.
Rejected because: TypeScript gives type safety, portals have complex JSON structures that need real logic.

### Playwright for all portals
Use browser automation even for portals with JSON APIs.
Rejected because: unnecessary overhead, slower, more resource intensive, no benefit.
