# Backlog

## Doing
- [ ] Feature: osobne abstrakcje dla fetcherów/classifierów (BaseFetcher, BaseLLMClassifier, sheets helper) — pozostałość Phase 4

## Todo (priorytetowo)
- [ ] (niski) Feature: `usage_daily_summary` — tabela z dziennymi agregatami tokenów/kosztów, zapisywana po każdym pipeline'ie

## Backlog (pomysły)
- `usage_daily_summary` — tabela z dziennymi agregatami tokenów/kosztów, zapisywana po każdym pipeline'ie. Obecnie podsumowanie (`printSummary()`) jest tylko w konsoli, ale surowe dane są w `usage_log` — można zawsze zrobić SELECT.

## Done (ostatnie 7 dni)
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
