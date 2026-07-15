# Changelog

## [Unreleased]
### Added
- Inicjalizacja projektu Morning Radar MVP
- AGENT.md — reguły pracy agenta (osobny kontekst, gałęzie, backlog/changelog)
- CONTEXT.md — język domeny (ubiquitous language)
- docs/adr/ — architektura decyzje (puste, gotowe na pierwszy ADR)
- BACKLOG.md — tracking zadań
- CHANGELOG.md — ten plik
- plany/mvp-implementation-plan.md — pełny plan implementacji po grill sessji

### Changed
*(brak)*

### Fixed
*(brak)*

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