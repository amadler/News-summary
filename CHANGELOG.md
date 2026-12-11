# Changelog

## [Unreleased]

### Added
- **Integracja coding-agent-workflow** — skopiowano i zaadaptowano 8 skilli (plan-grooming, close-backlog-item, implement-backlog-item, code-review, working-with-git-repositories, updating-backlog, audit-project-backlog, e2e-writing) do `.roo/skills/`, dodano hooki husky (`.husky/pre-commit`, `.husky/pre-push`), zaktualizowano `AGENTS.md` z sekcjami projektu, zainstalowano husky. Gałąź: `feature/integrate-workflow`.

### Fixed
- **Refactor: dokończenie konsolidacji pipeline** — odkomentowano `SchemaSheetsOutputStep` w `build-steps.ts` (przywrócono zapis do Google Sheets), usunięto martwy `save-signals.step.ts`. Typecheck i testy OK (74/74). Gałąź: `refactor`.

### Added
- **Skill: create-schema** — nowy skill `.roo/skills/create-schema/SKILL.md` + szablon `schemas/__template__.ts` — agent generujący kompletny plik schemy przez konwersację z użytkownikiem. Implementacja Phase 5 (Schema Agent) z ADR 0003.
- **Template: `schemas/__template__.ts`** — szablon z `// TODO:` do wypełnienia przez agenta przy tworzeniu nowego schematu badawczego

### Merged
- **`feature/schema-agnostic-pipeline`** → `master` — Schema-Agnostic Pipeline Framework
- **`feature/ollama-local-llm`** → `master` — lokalny Ollama zamiast płatnych API

### Changed
- **Ollama local LLM** — przepięcie z płatnych API (OpenRouter/Gemini) na lokalny Ollama `mistral:latest`. Zmiany:
  - `.env` — `DEEPSEEK_BASE_URL=http://localhost:11434/v1`, `DEEPSEEK_MODEL=mistral:latest`, `DEEPSEEK_API_KEY=ollama` (placeholder)
  - `src/core/llm-executor.ts` — naprawiony hardcodowany `baseUrl`; teraz używa `env.DEEPSEEK_BASE_URL` i `env.DEEPSEEK_MODEL` zamiast stałych
  - `.env.example` — zaktualizowany do domyślnej konfiguracji Ollama
  - `ENABLE_USAGE_TRACKING=false` — lokalny LLM jest darmowy, nie trzeba śledzić kosztów
- **Usunięto** — `GEMINI_API_KEY` z `.env` (niepotrzebny przy lokalnym deepseek providerze)

### Added
- **Schema-Agnostic Pipeline Framework** — nowy framework pozwalający na uruchamianie pipeline'u dla dowolnego research topicu przez pojedyncze CLI
- **`src/core/schema.types.ts`** — `SchemaDefinition<TLLMOutput, TTransformed>`: generyczny interfejs kontraktu dla schematów
- **`src/core/schema.validator.ts`** — `SchemaDefinitionSchema` (Zod) + `validateSchema()`: runtime walidacja struktury schematu
- **`src/core/schema.loader.ts`** — `loadSchema()`, `discoverSchemas()`: dynamiczne ładowanie schematów z katalogu `schemas/`
- **`src/core/build-steps.ts`** — `buildSteps(schema)`: generuje tablicę `PipelineStep[]` z definicji schematu
- **`src/core/llm-executor.ts`** — `LlmExecutor<TLLMOutput>`: generyczny executor LLM wspierający Gemini i DeepSeek, z retry + fallback, działający z dowolnym promptem i outputSchema
- **`src/core/pipeline-runner.ts`** — `runSchemaPipeline()`: generyczny runner pipeline'u dla schematów
- **`src/core/steps/`** — 6 generycznych/kofigurowalnych kroków pipeline'u:
  - `SchemaClassifyStep` — LLM ekstrakcja z promptem i outputSchema z schematu
  - `SchemaKeywordFilterStep` — filtrowanie po keywords z schematu
  - `SchemaScoringStep` — scoring z scorerem z schematu
  - `TransformStep` — opcjonalny krok transformacji post-LLM
  - `SaveResultsStep` — zapis do per-schema SQLite przez storage config
  - `SchemaSheetsOutputStep` — zapis do Google Sheets przez output config
- **`schemas/morning-radar.ts`** — pierwszy schemat: przeniesienie istniejącej logiki Morning Radar do formatu `SchemaDefinition`
- **CLI**: `npm run morning <schema-name>` — uruchom pipeline dla schematu; `npm run validate <schema-name>` — walidacja schematu; `npm run list-schemas` — lista dostępnych schematów
- **`src/jobs/pipeline.types.ts`** — `PipelineContext` rozszerzony o `llmConfig: LLMConfig` i `schemaName?: string`
- **`src/bootstrap.ts`** — `BootstrapResult` rozszerzony o `llmConfig: LLMConfig`; refaktor `buildClassifiers()` na `buildLlmConfig()` + `buildClassifiers()`

### Changed
- **`src/index.ts`** — przebudowany na CLI z 4 trybami: `cron` (legacy), `schema` (schema-agnostic), `validate`, `list`
- **`package.json`** — `"morning"` zmieniony na `tsx src/index.ts` (z `src/jobs/morning-radar.job.ts`); dodane `validate` i `list-schemas` skrypty
- **`tsconfig.json`** — `rootDir` zmieniony na `"."` (z `"src"`), `include` rozszerzony o `schemas/**/*`

### Added
- **src/usage/pipeline-logger.ts** — `PipelineLogger` class: log entries to SQLite `pipeline_log` table with run ID, step name, level, message, news context, error type, and stack trace
- **src/usage/tracker.ts** — `UsageTracker` class: record API usage (tokens, HTTP status, duration) to SQLite `usage_log` table, estimate costs, print summary
- **src/usage/rate-limit-guard.ts** — `RateLimitGuard` class: check RPM/TPM limits per service, warn when approaching thresholds
- **SQLite tables**: `pipeline_log` (run_id, step_name, level, message, error details) and `usage_log` (service, operation, tokens, http_status, duration_ms) in `initDatabase()`
- **env vars**: `ENABLE_USAGE_TRACKING`, `USAGE_WARN_AT_PERCENT`, `LLM_MONTHLY_BUDGET_USD` — configure usage tracking behaviour

### Changed
- **src/jobs/pipeline.types.ts** — `PipelineContext` now includes `logger: PipelineLogger` and `usageTracker: UsageTracker`
- **src/jobs/morning-radar.job.ts** — pipeline now initializes `PipelineLogger`, wraps each step with timing/error logging, prints error summary and usage summary on completion
- **All 9 pipeline steps** — replaced `console.log`/`console.error` with `ctx.logger.info()`/`ctx.logger.error()` for persistent logging
- **src/bootstrap.ts** — creates `UsageTracker`, passes it to classifiers and fetchers; `BootstrapResult` includes `usageTracker`
- **src/llm/gemini.classifier.ts** — extracts `usageMetadata` (promptTokenCount, candidatesTokenCount, totalTokenCount) after each API call and records via `UsageTracker`
- **src/llm/deepseek.classifier.ts** — extracts `usage` (prompt_tokens, completion_tokens, total_tokens) from API response and records via `UsageTracker`
- **src/fetchers/gdelt.fetcher.ts** — records HTTP status, duration, and errors to `UsageTracker` after each fetch
- **src/fetchers/google-news-rss.fetcher.ts** — records duration and errors to `UsageTracker` after each RSS parse
- **src/jobs/steps/sheets-output.step.ts** — records each Google Sheets API call (ensureSheetTab, appendEvents, appendAssetMap, appendMorningBrief, formatSheetTab) with duration to `UsageTracker`
- **.env.example** — added `ENABLE_USAGE_TRACKING`, `USAGE_WARN_AT_PERCENT`, `LLM_MONTHLY_BUDGET_USD`

### Fixed

- **src/config/parsers.ts** — helper functions: `parseCommaList()`, `parseSourcePriority()` for parsing env values
- **env vars**: `KEYWORD_ACTORS`, `KEYWORD_THEMES`, `GDELT_QUERY`, `GDELT_TIMESPAN`, `GEMINI_MODEL`, `SOURCE_PRIORITY` — domain-specific config moved from hardcoded code to env
- **src/jobs/pipeline.types.ts** — `PipelineContext`, `PipelineState`, `PipelineStep` interfaces for pipeline refactor
- **src/jobs/steps/fetch-news.step.ts** — `FetchNewsStep`: Step 1, fetches from all sources via `Promise.allSettled`
- **src/jobs/steps/deduplicate.step.ts** — `DeduplicateStep`: Step 2, cross-source deduplication
- **src/jobs/steps/save-raw-news.step.ts** — `SaveRawNewsStep`: Step 3, saves raw news to SQLite
- **src/jobs/steps/keyword-filter.step.ts** — `KeywordFilterStep`: Step 4, filters by actors/themes
- **src/jobs/steps/scoring.step.ts** — `ScoringStep`: Step 5, scores and caps news items
- **src/jobs/steps/classify.step.ts** — `ClassifyStep`: Step 6, LLM classification with primary+fallback
- **src/jobs/steps/map-to-assets.step.ts** — `MapToAssetsStep`: Step 7, 3-level rule engine mapping
- **src/jobs/steps/save-signals.step.ts** — `SaveSignalsStep`: Step 8, saves radar signals to SQLite
- **src/jobs/steps/sheets-output.step.ts** — `SheetsOutputStep`: Step 9, writes to Google Sheets tabs
- **src/bootstrap.ts** — centralized bootstrap: `buildClassifiers()`, `buildFetchers()`, `buildSheets()`, `bootstrap()`

- **src/sheets/google-sheets.client.ts** — `formatSheetTab()`: auto-resize columns, freeze header row, bold header with dark background, alternating row colors, text wrapping in selected columns
- **src/sheets/index.ts** — exports `formatSheetTab` and `FormatOptions` type
- **src/jobs/steps/sheets-output.step.ts** — now calls `formatSheetTab()` after appending data to each sheet tab (Events, AssetMap, MorningBrief)

### Changed
- **src/config/env.ts** — extended schema with 6 new env vars for research topic configuration
- **src/filters/keyword-filter.ts** — now reads actors/themes from `env.KEYWORD_ACTORS` and `env.KEYWORD_THEMES` instead of hardcoded arrays
- **src/config/queries.ts** — simplified: removed hardcoded `gdeltQuery` object and `googleNewsQueries` array; reads GDELT query from `env.GDELT_QUERY` and Google News queries from `env.GOOGLE_NEWS_QUERIES`
- **src/llm/gemini.classifier.ts** — model name now configurable via `env.GEMINI_MODEL` instead of hardcoded `"gemini-2.0-flash"`
- **src/fetchers/types.ts** — `SOURCE_PRIORITY` map now parsed from `env.SOURCE_PRIORITY` instead of hardcoded record
- **src/jobs/morning-radar.job.ts** — rewritten as pipeline orchestrator: iterates over `PipelineStep[]`, each step isolated in try/catch, collects errors in `PipelineContext`
- **src/index.ts** — simplified: uses `bootstrap()` from `src/bootstrap.ts`, defines `pipelineSteps` array, passes to `runMorningRadar()`
- **.env.example** — updated with new env vars, aligned `GOOGLE_NEWS_QUERIES` default with queries.ts

### Fixed
- **Step 8 early exit bug** — `return;` in sheets tab check exited the entire pipeline instead of just skipping sheets; now uses `sheetsEnabled = false; break;` to continue pipeline execution
- **Dead code** — `deduplicate()` from `src/filters/dedupe.ts` was never called; now integrated as Step 2 in the pipeline
- **LLM JSON parsing** — `parseClassificationResponse()` in `src/llm/schemas.ts` now strips markdown code fences (```json) and extracts JSON object via `{...}` boundary before `JSON.parse()`, fixing "Failed to parse JSON response" errors when LLM returns JSON wrapped in markdown blocks
- **Gaxios `Symbol(gaxios-gaxios-error)` w Google Sheets** — `formatSheetTab()` używał `addConditionalFormatRule` z `CUSTOM_FORMULA` i formułą `=MOD(ROW(),2)=0`, która jest odrzucana przez Google Sheets API (400 Bad Request). Zastąpiono `addBanding` — dedykowanym API do naprzemiennych kolorów wierszy, które nie wymaga formuły.
- **`addBanding` na drugim uruchomieniu** — Google Sheets API nie pozwala dodać pasmowania do zakresu, który już je ma. `formatSheetTab()` sprawdza teraz `sheet.bandedRanges` z metadanych arkusza: jeśli pasmowanie istnieje, używa `updateBanding` z istniejącym `bandedRangeId`; jeśli nie, używa `addBanding`.

---

## [0.1.0] — 2026-07-15
### Added
- **package.json** — zależności: TypeScript, tsx, dotenv, zod, better-sqlite3, node-cron, uuid
- **tsconfig.json** — target ES2022, module NodeNext, strict mode
- **.env.example** — wszystkie zmienne środowiskowe (LLM, Google Sheets, konfiguracja, źródła)
- **.gitignore** — node_modules, dist, data, .env
- **src/data/models.ts** — wszystkie typy i zod schemas: Actor, Theme, EventAction, RawNewsItem, EventClassification, AssetImpact, AssetClass, ImpactRule, RuleMatchType, RadarSignal, ReactionCheck
- **src/data/impact-rules.ts** — 6 reguł mapowania: trump_tariffs_china_escalation, trump_tariffs_china_deescalation, trump_fed_usd_threat, trump_oil_middle_east_escalation, musk_dogecoin_positive, musk_tesla_ai_positive
- **src/config/env.ts** — walidacja zmiennych środowiskowych przez zod
- **src/config/queries.ts** — zapytania GDELT (OR) i Google News RSS (5 fraz)
- **src/storage/sqlite.ts** — inicjalizacja bazy, tabele raw_news i radar_signals, indeksy
- **src/llm/types.ts** — interfejs LLMClassifier, typy LLMProvider, LLMConfig
- **src/llm/schemas.ts** — prompt klasyfikacyjny, buildClassificationPrompt, parseClassificationResponse z walidacją zod
- **src/llm/gemini.classifier.ts** — klasa GeminiClassifier (SDK @google/generative-ai, structured outputs JSON, retry z backoffem)
- **src/llm/deepseek.classifier.ts** — klasa DeepSeekClassifier (native fetch, JSON mode, retry z backoffem)
- **src/mapping/map-event-to-assets.ts** — silnik reguł 3-poziomowy: exact match → actor+theme → unmapped, mergeImpacts, sortowanie po confidence
- **src/fetchers/types.ts** — interfejs Fetcher, typ FetcherSource, mapa priorytetów źródeł
- **src/fetchers/gdelt.fetcher.ts** — fetcher GDELT API (native fetch, timeout, mapowanie na RawNewsItem)
- **src/fetchers/google-news-rss.fetcher.ts** — fetcher Google News RSS (rss-parser, wiele zapytań)
- **src/filters/keyword-filter.ts** — filtr słów kluczowych (aktorzy MVP: Trump, Musk; tematy MVP: tariffs, China, Fed, itd.)
- **src/filters/scoring.ts** — scoring newsów (+3 actor headline, +2 theme headline, +2 source whitelist, +1 recency, -2 opinion, -3 clickbait) + rankAndCap
- **src/filters/dedupe.ts** — deduplikacja po URL, znormalizowanym headline (stopwords, similarity), cross-source z priorytetem źródła
- **googleapis** — dependency dla Google Sheets API (sheets_v4)
- **src/sheets/google-sheets.client.ts** — initSheetsClient (JWT auth), ensureSpreadsheet, ensureSheetTab, getOrCreateSpreadsheet, isSheetTabEmpty
- **src/sheets/append-events.ts** — appendEvents: zapis RadarSignal[] do zakładki Events (16 kolumn, nagłówek jeśli pusta)
- **src/sheets/append-asset-map.ts** — appendAssetMap: zapis AssetImpact[] do zakładki AssetMap (13 kolumn, jeden wiersz na impact)
- **src/sheets/append-morning-brief.ts** — appendMorningBrief: ranking isMarketRelevant → eventStrength → novelty, maxRows, uzupełnienie nonRelevant, adnotacja błędu
- **src/sheets/index.ts** — barrel export wszystkich funkcji i typów
- **src/storage/processed-news.repository.ts** — repozytorium dla raw_news i radar_signals (saveRawNews, updateRawNewsStatus, saveRadarSignal, isUrlProcessed, getProcessedUrls, getRecentSignals)
- **src/jobs/morning-radar.job.ts** — pipeline 8 kroków: fetch → SQLite → keyword filter → scoring → LLM classification → mapping → SQLite signals → Google Sheets (każdy krok z obsługą błędów)
- **src/index.ts** — entry point z node-cron schedule, graceful shutdown SIGINT/SIGTERM
- **README.md** — pełna dokumentacja: architektura, instalacja, zmienne środowiskowe, uruchomienie, struktura projektu, jak dodać źródło/regułę, Sheets/LLM konfiguracja, DoD checklist
- **tests/filters/keyword-filter.test.ts** — testy filterByKeywords (aktor w title, snippet, case-insensitive, brak słów)
- **tests/filters/scoring.test.ts** — testy scoreNewsItem (aktor, theme, clickbait, opinion, recency) + rankAndCap
- **tests/filters/dedupe.test.ts** — testy deduplicate (URL exact match, podobny headline, priorytet źródła)
- **tests/data/impact-rules.test.ts** — testy spójności reguł (unikalne ID, walidacja pól, zakresy wartości)
- **tests/data/models.test.ts** — testy walidacji zod (poprawne/niepoprawne dane dla wszystkich schematów)

### Changed
- **src/jobs/morning-radar.job.ts** — fallback classifier now uses `fallbackApiKey` instead of `primaryApiKey` (was sending Gemini key to DeepSeek)
- **.env** — switched `DEEPSEEK_BASE_URL` from `api.deepseek.com` to `openrouter.ai/api/v1`, set `DEEPSEEK_MODEL` to `deepseek/deepseek-chat`
- **.env.example** — cleaned up duplicate `DEEPSEEK_MODEL` entries, aligned with OpenRouter config

### Fixed
- **DeepSeek 401 authentication error** — fallback classifier in `morning-radar.job.ts` was passing `llmConfig.apiKey` (Gemini key) to `DeepSeekClassifier` instead of the fallback API key. Fixed by spreading `{ ...llmConfig, apiKey: fallbackApiKey }` when constructing the fallback classifier.
- **Empty `DEEPSEEK_API_KEY` in `.env`** — key was blank, causing fallback to send an empty (or wrong) API key. Replaced with OpenRouter key and switched base URL to OpenRouter.