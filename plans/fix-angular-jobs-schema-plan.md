# Fix: Angular Jobs Schema — Plan zatwierdzony (DEPRECATED)

> **UWAGA**: Ten plan jest nieaktualny. Zastąpiony przez `plans/job-scraper-engine-plan.md`.
>
> **Co się zmieniło**: Odkryliśmy że JustJoin.it, NoFluffJobs i Pracuj.pl mają wewnętrzne REST API (JSON).
> Playwright jest niepotrzebny. Nowe podejście: HttpFetcherEngine + pluggable mappers per portal.
>
> Zobacz: [`plans/job-scraper-engine-plan.md`](job-scraper-engine-plan.md) | [`docs/adr/0004-http-scraper-engine-with-pluggable-mappers.md`](../docs/adr/0004-http-scraper-engine-with-pluggable-mappers.md)

## Stary plan (do archiwizacji)

### Fix : JustJoin.it scraper (Playwright) — zastąpiony przez API

**Stara decyzja**: Playwright zamiast Cheerio.
**Nowa decyzja**: HttpFetcherEngine + JustJoinApiMapper (REST API JSON).

### Web Scraper Module — zastąpiony przez HttpFetcherEngine

Pomysł na abstrakcyjny moduł scrapujący przez Playwright jest nieaktualny.
Portale mają JSON API, nie potrzebują browser automation.