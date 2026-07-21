# Plan Wdrożenia — Schema-Agnostic Pipeline Framework

## Cel
Przebudować Morning Radar z monolitycznego pipeline'u finansowego na framework,
gdzie każdy research topic to osobna schema (plik TypeScript) implementująca kontrakt `SchemaDefinition`.

---

## Diagram architektury docelowej

```mermaid
flowchart LR
    subgraph CLI
        A[npm run morning schema-name]
    end

    subgraph Framework
        B[loadSchema schema-name]
        C[buildSteps schema]
        D[runPipeline context + steps]
    end

    subgraph Schemas
        E[schemas/morning-radar.ts]
        F[schemas/fedeveloper_work.ts]
        G[schemas/gpu-prices.ts]
    end

    subgraph Databases
        H[data/morning-radar.db]
        I[data/fedeveloper_work.db]
        J[data/gpu-prices.db]
    end

    A --> B
    B --> C
    C --> D
    D --> E
    D --> F
    D --> G
    E --> H
    F --> I
    G --> J
```

## Diagram przepływu danych w pipeline

```mermaid
flowchart LR
    subgraph "Phase 1: Fetch"
        A1[FetchNewsStep] --> A2[DeduplicateStep]
        A2 --> A3[SaveRawNewsStep]
    end

    subgraph "Phase 2: Filter & Score (opcjonalne)"
        A3 --> B1[KeywordFilterStep]
        B1 --> B2[ScoringStep]
    end

    subgraph "Phase 3: Extract"
        B2 --> C1[ClassifyStep LLM]
        C1 --> C2[TransformStep opcjonalny]
    end

    subgraph "Phase 4: Output"
        C2 --> D1[SaveResultsStep]
        D1 --> D2[SheetsOutputStep]
    end

    B1 -.->|jeśli brak keywords| B2
    B2 -.->|jeśli brak scorer| C1
    C2 -.->|jeśli brak transform| D1

    style B1 stroke-dasharray: 5 5
    style B2 stroke-dasharray: 5 5
    style C2 stroke-dasharray: 5 5
```

## Fazy wdrożenia

### Phase 0: Fundamenty (projektowanie)
- [ ] ADR 0003 — schema-agnostic pipeline framework (done)
- [ ] CONTEXT.md — zaktualizowany o nowe terminy (done)
- [ ] Definicja `SchemaDefinition` interface
- [ ] Zod schema dla runtime walidacji SchemaDefinition
- [ ] Template `schemas/__template__.ts`

### Phase 1: Core framework
- [ ] Utworzyć `src/core/schema.types.ts` — SchemaDefinition interface
- [ ] Utworzyć `src/core/schema.validator.ts` — Zod schema dla SchemaDefinition
- [ ] Utworzyć `src/core/schema.loader.ts` — dynamiczne ładowanie schem z katalogu `schemas/`
- [ ] Utworzyć `src/core/build-steps.ts` — `buildSteps(schema)` — generuje pipeline steps z schemy
- [ ] Zmodyfikować `src/bootstrap.ts` — otwiera per-schema bazę SQLite + usage tracking

### Phase 2: Generyczne kroki pipeline'u
- [ ] **FetchNewsStep** — już generyczny (bierze fetchery z schemy)
- [ ] **KeywordFilterStep** — konfigurowalny (bierze keywords z schemy, opcjonalny)
- [ ] **ScoringStep** — konfigurowalny (bierze scorer z schemy, opcjonalny)
- [ ] **ClassifyStep** — generyczny (bierze prompt + outputSchema z schemy)
- [ ] **TransformStep** — NOWY (opcjonalny, bierze transform z schemy)
- [ ] **SaveResultsStep** — NOWY (zapisuje do per-schema SQLite przez storage)
- [ ] **SheetsOutputStep** — generyczny (bierze columns + mapToRow z schemy)
- [ ] Usunąć/starszyć **MapToAssetsStep** (był finance-specific)
- [ ] Usunąć/starszyć **SaveSignalsStep** (zastąpiony przez SaveResultsStep)

### Phase 3: CLI + schema loading
- [ ] Dodać `npm run morning <schema-name>` w `src/index.ts`
- [ ] Schema discovery — skanuje `schemas/` katalog
- [ ] `npm run validate <schema-name>` — ładuje i waliduje schemat

### Phase 4: Rewrite morning-radar jako schema
- [ ] Utworzyć `schemas/morning-radar.ts` — przenieść całą obecną logikę do schemy
- [ ] Zachować deduplikację, scoring, impact rules jako część schemy
- [ ] Zachować backward compatibility

### Phase 5: Schema agent
- [ ] Zaprojektować flow konwersacji agenta
- [ ] Zaimplementować agenta (pyta o źródła, model danych, output)
- [ ] Agent generuje kompletny plik `.ts` + tworzy wpis w package.json
- [ ] Test: wygenerować `fedeveloper_work_search` przez agenta

### Phase 6: Pierwszy nowy schemat (manualnie)
- [ ] Utworzyć `schemas/fedeveloper_work_search.ts` recznie
- [ ] Dodać fetcher API dla justjoin.it (HttpFetcherEngine + JustJoinApiMapper) — szczegóły: `plans/job-scraper-engine-plan.md`
- [ ] Skonfigurować LLM prompt dla ofert pracy
- [ ] Uruchomić: `npm run morning fedeveloper_work_search`