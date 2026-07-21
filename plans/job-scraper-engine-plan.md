# Plan: Job Scraper Engine — HttpFetcherEngine + Pluggable Mappers

## Status
Plan zatwierdzony po grill session. Do implementacji w Code mode.

## Architecture

```
src/fetchers/
├── types.ts                          ← Rozszerzony Fetcher + FetcherConfig
├── http-fetcher-engine.ts            ← NOWY: generyczny silnik HTTP
├── mappers/
│   ├── response-mapper.types.ts      ← NOWY: interfejs ResponseMapper
│   ├── justjoin-api.mapper.ts        ← NOWY: mapper dla JustJoin.it
│   ├── nofluff-api.mapper.ts         ← NOWY: mapper dla NoFluffJobs
│   └── pracuj-pl.mapper.ts           ← NOWY: mapper dla Pracuj.pl
├── justjoin-api.fetcher.ts           ← NOWY: wrapper JustJoin.it
├── nofluff-api.fetcher.ts            ← NOWY: wrapper NoFluffJobs
├── pracuj-pl.fetcher.ts              ← NOWY: wrapper Pracuj.pl
├── justjoin-rss.fetcher.ts           ← istniejący (do usunięcia po migracji)
├── gdelt.fetcher.ts                  ← istniejący (bez zmian)
└── google-news-rss.fetcher.ts        ← istniejący (bez zmian)
```

## Data Flow

```mermaid
flowchart LR
    A[Schema: angular-jobs.ts] -->|definiuje| B[JustJoinApiFetcher]
    A -->|definiuje| C[NoFluffJobsApiFetcher]
    A -->|definiuje| D[PracujPlApiFetcher]
    
    B -->|używa| E[HttpFetcherEngine]
    C -->|używa| E
    D -->|używa| E
    
    E -->|parsuje JSON przez| F[JustJoinMapper]
    E -->|parsuje JSON przez| G[NoFluffMapper]
    E -->|parsuje JSON przez| H[PracujPlMapper]
    
    F -->|zwraca| I[RawNewsItem[]]
    G -->|zwraca| I
    H -->|zwraca| I
    
    I -->|trafia do| J[Pipeline: FetchNewsStep]
    J -->|Promise.allSettled| K[DeduplicateStep]
    K -->|unikalne| L[dalsze kroki pipeline'u]
```

## Taski implementacyjne

### Phase 1: Core Engine

#### Task 1.1: Rozszerzyć Fetcher interface
- **Plik**: `src/fetchers/types.ts`
- **Zmiany**:
  - Dodać `FetcherConfig` interface: `{ query: string; filters?: Record<string, string>; maxItems?: number }`
  - Zmienić `Fetcher.fetch(query: string)` → `Fetcher.fetch(config: FetcherConfig)`
  - Zachować wsteczną kompatybilność (stare fetchery GDELT, Google News RSS)
- **Test**: kompilacja TypeScript, istniejące testy przechodzą

#### Task 1.2: Stworzyć HttpFetcherEngine
- **Plik**: `src/fetchers/http-fetcher-engine.ts`
- **Odpowiedzialność**:
  - Wykonuje HTTP request (GET/POST) z configurowalnymi headers
  - Paginacja: wspiera `offset` (JustJoin.it), `page` (NoFluffJobs), `cursor`
  - Rate limiting: configurowalny delay między requestami + jitter ±30%
  - Retry: max 3, exponential backoff (1s, 2s, 4s), zmiana User-Agent przy retry
  - Timeout: configurowalny (domyślnie 15s)
  - Zbiera wszystkie strony do jednej tablicy
- **Interfejs**:
  ```typescript
  class HttpFetcherEngine {
    constructor(private config: HttpFetcherEngineConfig) {}
    async fetch(config: FetcherConfig): Promise<RawNewsItem[]>;
  }
  ```

#### Task 1.3: Stworzyć ResponseMapper interface
- **Plik**: `src/fetchers/mappers/response-mapper.types.ts`
- **Interfejs**:
  ```typescript
  interface ResponseMapper {
    /** Wyciąga tablicę items z JSON-a response */
    extractItems(rawJson: unknown): unknown[];
    /** Mapuje pojedynczy item na RawNewsItem */
    mapToRawNewsItem(item: unknown, source: string, query: string): RawNewsItem;
    /** Opcjonalnie: wyciąga cursor/offset do następnej strony */
    extractNextPage?(rawJson: unknown): number | string | null;
  }
  ```

### Phase 2: Portal Mappers

#### Task 2.1: JustJoin.it Mapper
- **Plik**: `src/fetchers/mappers/justjoin-api.mapper.ts`
- **Endpoint**: `GET https://justjoin.it/api/candidate-api/offers`
- **Query params**: `skills={query}&from={offset}&itemsCount={pageSize}&sortBy=match&orderBy=descending&isPromoted=true`
- **Paginacja**: offset (from), pageSize=100
- **Mapowanie**:
  - `title` → `item.title`
  - `company` → `item.companyName`
  - `salary` → `item.employmentTypes[?type="b2b"].from-to` (PLN)
  - `location` → `item.city`
  - `remote` → `item.workplaceType === "remote"`
  - `skills` → `item.requiredSkills[].name`
  - `url` → `https://justjoin.it/offers/${item.slug}`
  - `publishedAt` → `item.publishedAt`

#### Task 2.2: NoFluffJobs Mapper
- **Plik**: `src/fetchers/mappers/nofluff-api.mapper.ts`
- **Endpoint**: `POST https://nofluffjobs.com/api/search/posting`
- **Query params**: `?pageTo={page}&pageSize=20&salaryCurrency=PLN&salaryPeriod=month&region=pl&language=pl-PL`
- **Body**: `{ criteria: "", url: { searchParam: "{query}" }, rawSearch: "{query}", pageSize: 20, withSalaryMatch: true }`
- **Paginacja**: page (pageTo), pageSize=20
- **Mapowanie**:
  - `title` → `item.title`
  - `company` → `item.name`
  - `salary` → `item.salary.from-to` (PLN, B2B)
  - `location` → `item.location.places[0].city`
  - `remote` → `item.location.fullyRemote`
  - `skills` → `item.tiles.values[?type="requirement"].value`
  - `seniority` → `item.seniority[0]`
  - `url` → `https://nofluffjobs.com/pl/job/${item.url}`

#### Task 2.3: Pracuj.pl Mapper
- **Plik**: `src/fetchers/mappers/pracuj-pl.mapper.ts`
- **Endpoint**: `GET https://massachusetts.pracuj.pl/recommendedJobOffers/listing/grouped`
- **Query params**: `?languageCode=pl&offset={offset}&limit=15&source=pracujpl&context=list`
- **Paginacja**: offset, limit=15
- **Mapowanie**:
  - `title` → `item.jobTitle`
  - `company` → `item.companyName`
  - `salary` → `item.salaryDisplayText` (często pusty — może być w `offers[0]`)
  - `location` → `item.offers[0].displayWorkplace`
  - `workModes` → `item.workModes[0]` (hybrydowa/stacjonarna/zdalna)
  - `contractType` → `item.typesOfContract[0]`
  - `positionLevel` → `item.positionLevels[0]`
  - `url` → `item.offers[0].offerAbsoluteUri`
  - `publishedAt` → `item.lastPublicated`

### Phase 3: Portal Fetchers (wrappers)

#### Task 3.1: JustJoinApiFetcher
- **Plik**: `src/fetchers/justjoin-api.fetcher.ts`
- Cienki wrapper łączący `HttpFetcherEngine` + `JustJoinApiMapper`
- Implementuje `Fetcher` interface

#### Task 3.2: NoFluffJobsApiFetcher
- **Plik**: `src/fetchers/nofluff-api.fetcher.ts`
- Cienki wrapper łączący `HttpFetcherEngine` + `NoFluffApiMapper`

#### Task 3.3: PracujPlApiFetcher
- **Plik**: `src/fetchers/pracuj-pl.fetcher.ts`
- Cienki wrapper łączący `HttpFetcherEngine` + `PracujPlMapper`

### Phase 4: Update Schema

#### Task 4.1: Update angular-jobs schema
- **Plik**: `schemas/angular-jobs.ts`
- **Zmiany**:
  - Zastąpić `JustJoinRssFetcher` → `JustJoinApiFetcher`
  - Dodać `NoFluffJobsApiFetcher`
  - Dodać `PracujPlApiFetcher`
  - Dodać `filters` do konfiguracji (np. `{ experienceLevel: "senior" }`)
  - Ustawić `maxItems: 20` na czas developmentu

#### Task 4.2: Update FetchNewsStep
- **Plik**: `src/jobs/steps/fetch-news.step.ts`
- **Zmiany**:
  - Przekazywać `FetcherConfig` zamiast pustego stringa
  - Config pochodzi z schemy (query, filters, maxItems)

### Phase 5: Cleanup

#### Task 5.1: Usunąć JustJoinRssFetcher
- **Plik**: `src/fetchers/justjoin-rss.fetcher.ts`
- Po potwierdzeniu że API fetcher działa poprawnie

#### Task 5.2: Testy
- **Pliki**: `tests/fetchers/`
- Unit testy dla każdego mappera (mock JSON → oczekiwane RawNewsItem)
- Integration test dla HttpFetcherEngine (mock HTTP)
- Test dla PartialFailureError

## Rate Limiting Strategy

| Portal | Delay | Jitter | Max Retries | User-Agent |
|--------|-------|--------|-------------|------------|
| JustJoin.it | 1s | ±30% | 3 | Rotacja (3-5 UA) |
| NoFluffJobs | 2s | ±30% | 3 | Rotacja (3-5 UA) |
| Pracuj.pl | 1.5s | ±30% | 3 | Rotacja (3-5 UA) |

## Edge Cases — Decyzje

| Scenariusz | Decyzja |
|------------|---------|
| API się zmienia | Mapper rzuca błąd → pipeline loguje + kontynuuje z innymi portalami |
| Rate limiting (429) | Retry z backoffem, zmiana UA. Po 3 failed → błąd, reszta działa |
| Brak ofert | Fetcher zwraca `[]`, pipeline loguje "0 offers from {source}" |
| Częściowy failure | `Promise.allSettled` — każdy fetcher niezależny |
| Deduplikacja między portalami | Po zebraniu wyników, w `DeduplicateStep` (istniejący) |
| Portal padł (timeout) | Timeout 15s → błąd → log → kontynuuj |

## Future: Separation to npm package

Gdy liczba portali przekroczy 5:
1. Wydzielić `HttpFetcherEngine` + `ResponseMapper` do `@morning-radar/scraper-engine`
2. Zostawić mappers w głównym repo (są domenowo-specific)
3. Dodać monorepo (Turborepo/Nx) jeśli potrzeba

## Not Implemented (świadomie pominięte)

- **Playwright** — niepotrzebny, wszystkie portale mają JSON API
- **robots.txt parsing** — nie dotyczy backend-to-backend API
- **Proxy rotation** — overkill na tym etapie
- **CORS** — nie dotyczy Node.js backendu
- **Własna baza w fetcherze** — fetcher tylko zwraca dane, DB to krok pipeline'u
