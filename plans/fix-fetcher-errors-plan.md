# Plan: Fix HTTP 400 Errors in Angular-Jobs Schema Fetchers

## Problem

Running `npm run morning angular-jobs` produces 0 results because all fetchers return HTTP 400 errors.

## Diagnostic Results (2026-12-12)

### 1. JustJoin.it — Response wrapper changed ✅ Fixable

| Aspect | Old | New |
|--------|-----|-----|
| **HTTP Status** | 200 | 200 ✅ |
| **Response shape** | `{ offers: [...] }` | `{ data: [...], meta: {...} }` |
| **Item structure** | `id`, `title`, `slug`, `city`, `workplaceType`, `companyName`, `publishedAt`, `requiredSkills`, `employmentTypes` | Same fields ✅ |

**Root cause**: Mapper's [`JustJoinResponse`](src/fetchers/mappers/justjoin-api.mapper.ts:28) expects `response.offers` but the API now returns `response.data`.

**Fix**: Change `extractItems` to look for `response.data` instead of `response.offers`.

### 2. NoFluffJobs — Query params + response wrapper changed ✅ Fixable

| Aspect | Old | New |
|--------|-----|-----|
| **HTTP Status** | 200 | 200 (with query params) ✅ |
| **Required query params** | None | `?salaryCurrency=PLN&salaryPeriod=month` |
| **Response shape** | Bare array `[...]` | `{ postings: [...], totalCount, totalPages, ... }` |
| **Item structure** | `id`, `title`, `name`, `url`, `seniority[]`, `salary`, `location.places[].city`, `location.fullyRemote`, `tiles.values[]` | Same fields ✅ |

**Root cause**: 
1. API now requires `salaryCurrency` and `salaryPeriod` as URL query parameters (not body fields). Missing these → HTTP 400.
2. Response structure changed from bare array to `{ postings: [...] }`.

**Fix**: 
1. Add query params `?salaryCurrency=PLN&salaryPeriod=month` to [`ENGINE_CONFIG`](src/fetchers/nofluff-api.fetcher.ts:13) via `headers` or URL override
2. Update mapper's [`extractItems`](src/fetchers/mappers/nofluff-api.mapper.ts:62) to return `response.postings`

### 3. Pracuj.pl — API behind Cloudflare ❌ Cannot fix with HTTP

| Aspect | Old | New |
|--------|-----|-----|
| **HTTP Status** | 200 | 400 (massachusetts subdomain) / 403 (www - Cloudflare) |
| **Response** | JSON with offers | Empty body (400) or Cloudflare challenge (403) |

**Root cause**: The `massachusetts.pracuj.pl` API endpoint is dead. All `www.pracuj.pl/api/*` endpoints are now behind Cloudflare protection (returns "Just a moment..." HTML challenge).

**Options**:
- **Option A**: Remove Pracuj.pl from the `angular-jobs` schema (accept it's no longer accessible via HTTP)
- **Option B**: Replace with Playwright-based fetcher (contradicts ADR 0004)
- **Option C**: Find a different public API endpoint

**Recommendation**: Option A — remove Pracuj.pl from the schema. The two remaining fetchers (JustJoin.it + NoFluffJobs) already provide good coverage.

## Required File Changes

| File | Change |
|------|--------|
| [`src/fetchers/mappers/justjoin-api.mapper.ts`](src/fetchers/mappers/justjoin-api.mapper.ts) | `JustJoinResponse.offers` → `data` in `extractItems` |
| [`src/fetchers/mappers/nofluff-api.mapper.ts`](src/fetchers/mappers/nofluff-api.mapper.ts) | `extractItems`: check `rawJson.postings` instead of `Array.isArray(rawJson)` |
| [`src/fetchers/nofluff-api.fetcher.ts`](src/fetchers/nofluff-api.fetcher.ts) | Add `?salaryCurrency=PLN&salaryPeriod=month` to `baseUrl` or as query params |
| [`schemas/angular-jobs.ts`](schemas/angular-jobs.ts) | Remove `PracujPlApiFetcher` from fetchers array |
| [`src/fetchers/http-fetcher-engine.ts`](src/fetchers/http-fetcher-engine.ts) | Revert temp diagnostic logging (response body on 4xx) |

## Out of scope

- Fixing `morning-radar` schema fetchers (GDELT, Google News RSS) — not reported as broken
- Rewriting Pracuj.pl fetcher with Playwright — contradicts ADR 0004
- Redesigning fetcher architecture — only fixing what's broken