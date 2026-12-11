# Plan: oddzielenie domeny od core'u

## Cel

Usunąć finansowe typy i logikę z `src/` do `schemas/morning-radar/`, żeby core pipeline był naprawdę schema-agnostyczny, a każdy schema był samowystarczalnym katalogiem.

## Krok 1: Katalog per schema

### Zmiana w loaderze

```typescript
// schema.loader.ts — obecnie
discoverSchemas() → szuka schemas/*.ts

// Po zmianie
discoverSchemas() → szuka schemas/*.ts ORAZ schemas/*/index.ts
loadSchema(name)  → próbuje schemas/{name}.ts, potem schemas/{name}/index.ts
```

### Nowa struktura

```
schemas/
  morning-radar/
    index.ts              ← schema definition (cienki)
    models.ts             ← EventClassification, RadarSignal, AssetImpact...
    impact-rules.ts       ← reguły biznesowe (przeniesione)
    map-event-to-assets.ts ← silnik mapowania (przeniesiony + uogólniony)

  angular-jobs/
    index.ts              ← schema definition (już jest)

  __template__.ts         ← szablon
```

## Krok 2: Generyczny PipelineState

```typescript
// src/core/pipeline.types.ts
export interface PipelineState {
  allNews: RawNewsItem[];
  scoredNews: RawNewsItem[];
  /** Schema-specific data — każdy schema wkłada co chce */
  schemaData?: Record<string, unknown>;
}
```

### Konsekwencje

| Step | Przed | Po |
|---|---|---|
| `classify.step.ts` | zapisuje `state.classifications = [...]` | zapisuje `state.schemaData = { classifications: [...] }` |
| `transform.step.ts` | czyta `state.classifications` | czyta `state.schemaData` |
| `save-results.step.ts` | czyta `state.signals` | czyta `state.schemaData` |
| `pipeline.types.ts` | importuje `EventClassification`, `RadarSignal` | NIE importuje finansowych typów |

## Krok 3: Walidator — optional fields

```typescript
// schema.validator.ts
llm: z.object({
  systemPrompt: z.string().min(1).optional(),  // ← optional (autoSchema)
  outputSchema: z.any(),
}),
storage: z.object({...}).optional(),  // ← optional (autoSchema)
output: z.object({...}).optional(),   // ← optional (autoSchema)
```

## Krok 4: Przeniesienie plików morning-radar

| Plik | Skąd | Dokąd |
|---|---|---|
| `src/data/impact-rules.ts` | `src/data/` | `schemas/morning-radar/impact-rules.ts` |
| `src/mapping/map-event-to-assets.ts` | `src/mapping/` | `schemas/morning-radar/map-event-to-assets.ts` |
| `src/data/models.ts` (część) | `src/data/` | `schemas/morning-radar/models.ts` |

**W `src/data/models.ts` zostaje tylko:** `RawNewsItem`, `RawNewsItemSchema`

## Krok 5: Uogólnienie map-event-to-assets

```typescript
// Przed: sztywne typy finansowe
function mapEventToAssets(
  classification: EventClassification,
  rules: ImpactRule[],
): MappingResult

// Po: generyczny matcher reguł
function matchRules<TInput, TRule, TResult>(
  input: TInput,
  rules: TRule[],
  matcher: (input: TInput, rule: TRule) => boolean,
  extractor: (rule: TRule) => TResult[],
): { results: TResult[]; matchType: string; matchedRuleId?: string }
```

## Krok 6: SchemaDefinition — opcjonalne storage/output

```typescript
// schema.types.ts
export interface SchemaDefinition<...> {
  // ...
  storage?: { ... }    // ← optional (autoSchema jako fallback)
  output?: { ... }     // ← optional (autoSchema jako fallback)
}
```

Pipeline przed użyciem sprawdza:
```typescript
if (!schema.storage) {
  schema.storage = autoSchema(schema.name, schema.llm.outputSchema).storage;
}
```

## Podsumowanie zmian

| Plik | Rodzaj zmiany |
|---|---|
| `src/core/schema.types.ts` | `storage` + `output` → optional |
| `src/core/schema.validator.ts` | `systemPrompt` + `storage` + `output` → optional |
| `src/core/schema.loader.ts` | Obsługa katalogów `schemas/*/index.ts` |
| `src/core/pipeline.types.ts` | `classifications` + `signals` → `schemaData?` |
| `src/core/steps/classify.step.ts` | Zapisuje do `schemaData` |
| `src/core/steps/transform.step.ts` | Czyta z `schemaData` |
| `src/core/steps/save-results.step.ts` | Czyta z `schemaData` |
| `src/core/pipeline-runner.ts` | Auto-fallback dla storage/output |
| `src/data/models.ts` | Zostaje tylko `RawNewsItem` |
| `src/data/impact-rules.ts` | → usuń (przeniesione) |
| `src/mapping/map-event-to-assets.ts` | → usuń (przeniesione) |
| `schemas/morning-radar/index.ts` | Nowy plik (cienki schema) |
| `schemas/morning-radar/models.ts` | Nowy plik (finansowe typy) |
| `schemas/morning-radar/impact-rules.ts` | Nowy plik (przeniesione) |
| `schemas/morning-radar/map-event-to-assets.ts` | Nowy plik (uogólnione) |
| `schemas/__template__.ts` | Aktualizacja |
| `schemas/angular-jobs/index.ts` | Przeniesiony z `angular-jobs.ts` |

## Kolejność implementacji

```
Krok 1: Loader (katalogi)
Krok 2: SchemaDefinition (optional storage/output)
Krok 3: Walidator (optional fields)
Krok 4: PipelineState (schemaData)
Krok 5: Stepy (classify, transform, save-results)
Krok 6: Pipeline-runner (auto-fallback)
Krok 7: Przeniesienie plików morning-radar
Krok 8: Uogólnienie map-event-to-assets
Krok 9: Typecheck + testy
Krok 10: Commit
```
