# Backlog

## Doing

## Todo (priorytetowo)
- [ ] Fix: Database connection closed wisi i nie wychodzi z plikacji
- [ ] Fix: Google Sheets `themeColor` → `rgbColor` — themeColor("WHITE"/"DARK_GRAY_1") są niepoprawne w Google Sheets API v4, zastąpić rgbColor
- [ ] **Phase 6: HttpFetcherEngine + mappers** — zastąpić martwy JustJoinRssFetcher generycznym HttpFetcherEngine + mapperami dla JustJoin.it, NoFluffJobs, Pracuj.pl. Szczegóły: `plans/job-scraper-engine-plan.md`
- [ ] Phase 5: Schema agent — zaprojektować i zaimplementować agenta generującego schematy przez konwersację
- [ ] (niski) Feature: `usage_daily_summary` — tabela z dziennymi agregatami tokenów/kosztów

## Backlog (pomysły)
- `usage_daily_summary` — tabela z dziennymi agregatami tokenów/kosztów, zapisywana po każdym pipeline'ie
- Schema agent — LLM agent pytający o źródła, model danych, output i generujący kompletny plik `.ts`
- **Web Scraper Module** — (DEPRECATED) Zastąpiony przez HttpFetcherEngine + mappers. Portale mają JSON API, Playwright niepotrzebny.

## Done (ostatnie 7 dni)
- [x] **Integracja coding-agent-workflow** — skopiowanie i adaptacja 8 skilli, hooków husky (pre-commit/pre-push), aktualizacja AGENTS.md, instalacja husky — gałąź: `feature/integrate-workflow` — 2026-12-11
- [x] **Refactor: dokończenie konsolidacji pipeline** — odkomentowanie SheetsOutput w build-steps.ts, usunięcie martwego save-signals.step.ts, typecheck + testy OK — gałąź: `refactor` — 2026-12-11
- [x] **Skill: create-schema** — utworzenie `.roo/skills/create-schema/SKILL.md` + `schemas/__template__.ts` — skill dla agenta do generowania nowych schematów przez konwersację — 2026-07-20
- [x] **Merge do mastera** — `feature/schema-agnostic-pipeline` + `feature/ollama-local-llm` — 2026-07-20
- [x] Feature: Ollama local LLM — przepięcie z płatnych API (OpenRouter/Gemini) na lokalny Ollama mistral:latest — gałąź: `feature/ollama-local-llm` — 2026-07-20
- [x] Feature: Schema-Agnostic Pipeline Framework — gałąź: `feature/schema-agnostic-pipeline` — 2026-07-20
- [x] Feature: Usage Tracking + Pipeline Logger — śledzenie limitów API, tokenów, logowanie błędów pipeline'u — gałąź: `feature/usage-tracking-and-logging` — 2026-07-19
- [x] Phase 4: Reszta — formatSheetTab, fix gaxios banding — 2026-07-19
- [x] Phase 3: Pipeline refactor — rozbić morning-radar.job.ts na PipelineStep + osobne pliki — 2026-07-16
- [x] Phase 1: Konfiguracja — scentralizowanie rozproszonej konfiguracji do env — 2026-07-16
- [x] Phase 2: Dead code + bug — dodanie deduplicate() do pipeline'u, naprawa return w Step 8 — 2026-07-16
- [x] Fix: DeepSeek 401 — fallback classifier używał primary API key zamiast fallbackApiKey — 2026-07-16
- [x] Fix: .env — puste DEEPSEEK_API_KEY, przejście na OpenRouter — 2026-07-16
- [x] Fix: .env.example — usunięcie duplikatów DEEPSEEK_MODEL — 2026-07-16
- [x] Etap 5: Pipeline + cron + testy + README — 2026-07-15
- [x] Etap 4: Google Sheets (3 zakładki, append) — 2026-07-15
- [x] Etap 1: Projekt + podstawy (modele, reguły, SQLite, config) — 2026-07-15
- [x] Etap 2: Fetchowanie + filtrowanie (GDELT, Google News RSS, scoring, dedup) — 2026-07-15
- [x] Etap 3: LLM + mapowanie (Gemini, DeepSeek, silnik reguł) — 2026-07-15