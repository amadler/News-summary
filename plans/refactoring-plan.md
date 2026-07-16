# Refactoring Plan — Morning Radar

## Priorytety (wg ustaleń)

1. **Konfiguracja** — scentralizować rozproszoną konfigurację
2. **Dead code + bug w Step 8** — usunąć dead code, naprawić buga
3. **Pipeline refactor** — rozbić `morning-radar.job.ts` na Pipeline
4. **Reszta** — abstrakcje w fetcherach/classifierach, sheets helper, deduplikacja keywordów

---

## Zasada kategoryzacji configu

**"Czy ta wartość zmieni się, gdy zmienię temat researchu?"**

| Kategoria | Trafia do env? | Przykłady |
|---|---|---|
| 🔵 **Domain — research topic** | ✅ TAK | GDELT query, Google News queries, keyword actors, keyword themes |
| 🟡 **Algorithmic tuning** | ⚠️ TYLKO jeśli chcesz tunningować bez deployu | Scoring weights, model name |
| 🟢 **Generic utility** | ❌ NIE — zostaje w kodzie | Stopwords (NLP), opinion/clickbait indicators (heurystyki newsowe) |

---

## Phase 1: Konfiguracja

### Cel
Przenieść tylko **domain-specific** wartości do env, resztę zostawić w kodzie.

### Task 1.1: Rozszerzyć schema env

**Plik**: [`src/config/env.ts`](src/config/env.ts)

Dodać do `envSchema`:

```typescript
// Domain — research topic (🔵)
KEYWORD_ACTORS: z.string().default("Trump,Musk"),
KEYWORD_THEMES: z.string().default("tariffs,China,Fed,dollar,oil,Iran,crypto,Tesla,Dogecoin,OpenAI,xAI,AI"),
GDELT_QUERY: z.string().default("Trump tariff China OR Trump Fed rate OR Elon Musk Tesla OR oil Middle East OR Trump China trade"),
GDELT_TIMESPAN: z.string().default("24h"),

// Algorithmic tuning (🟡)
GEMINI_MODEL: z.string().default("gemini-2.0-flash"),
SOURCE_PRIORITY: z.string().default("gdelt=10,google_news_rss=5"),
```

### Task 1.2: Zaktualizować pliki kodu

| Plik | Co zmienić |
|---|---|
| [`src/filters/keyword-filter.ts`](src/filters/keyword-filter.ts) | Usunąć hardcodowane `ACTORS`, `THEMES`, `KEYWORDS_LOWER`. Wczytać z `env.KEYWORD_ACTORS` i `env.KEYWORD_THEMES` |
| [`src/config/queries.ts`](src/config/queries.ts) | Usunąć hardcodowane `gdeltQuery.query` i `googleNewsQueries[]`. Wczytać z `env.GDELT_QUERY` i `env.GOOGLE_NEWS_QUERIES` |
| [`src/llm/gemini.classifier.ts`](src/llm/gemini.classifier.ts) | Usunąć hardcodowany `"gemini-2.0-flash"`. Wczytać z `env.GEMINI_MODEL` |
| [`src/fetchers/types.ts`](src/fetchers/types.ts) | Usunąć hardcodowaną `SOURCE_PRIORITY` mapę. Wczytać z `env.SOURCE_PRIORITY` |

### Task 1.3: Usunąć duplikację Google News queries

W [`src/config/env.ts`](src/config/env.ts) — zmienić domyślną wartość `GOOGLE_NEWS_QUERIES` na to, co jest w [`queries.ts:28`](src/config/queries.ts:28):

```
"Trump tariff China,Trump Federal Reserve,Elon Musk Tesla,Middle East oil,China trade war"
```

Następnie w [`queries.ts`](src/config/queries.ts) — wczytywać z env zamiast hardkodowanej tablicy.

### Task 1.4: Dodać helper do parsowania list z env

Nowy plik: [`src/config/parsers.ts`](src/config/parsers.ts)

```typescript
export function parseCommaList(value: string): string[] {
  return value.split(",").map(s => s.trim()).filter(Boolean);
}

export function parseSourcePriority(value: string): Record<string, number> {
  const map: Record<string, number> = {};
  for (const entry of value.split(",")) {
    const [key, val] = entry.split("=").map(s => s.trim());
    if (key && val) map[key] = Number(val);
  }
  return map;
}
```

### Task 1.5: Zostawiamy w kodzie (🟢 generic utility)

Następujące wartości **NIE idą do env**:

| Wartość | Plik | Uzasadnienie |
|---|---|---|
| Stopwords (97 linii) | [`src/filters/dedupe.ts:7-103`](src/filters/dedupe.ts:7) | Generyczne NLP — nie zmienia się z tematem |
| Opinion indicators | [`src/filters/scoring.ts:24-33`](src/filters/scoring.ts:24) | Generyczne heurystyki newsowe |
| Clickbait indicators | [`src/filters/scoring.ts:35-56`](src/filters/scoring.ts:35) | Generyczne heurystyki newsowe |
| Scoring weights | [`src/filters/scoring.ts:71-108`](src/filters/scoring.ts:71) | Stabilne parametry algorytmu |

---

## Phase 2: Dead code + bug w Step 8

### Task 2.1: Dodać deduplicate() do pipeline'u

**Plik**: [`src/filters/dedupe.ts`](src/filters/dedupe.ts)

- Zachować plik
- Dodać `deduplicate()` do pipeline'u jako osobny krok między fetch a keyword filter

### Task 2.2: Naprawić bug w Step 8

**Plik**: [`src/jobs/morning-radar.job.ts:231`](src/jobs/morning-radar.job.ts:231)

Zamienić `return;` na wyłączenie sheets:

```typescript
if (!ok) {
  errors.push(`Cannot ensure sheet tab "${tab.label}"`);
  console.error(`  ❌ Cannot ensure sheet tab "${tab.label}" — skipping sheets`);
  sheets = null;  // ✅ wyłącza sheets, pipeline leci dalej
  break;
}
```

---

## Phase 3: Pipeline refactor

### Cel
Rozbić `morning-radar.job.ts` na czytelny pipeline z izolowanymi krokami. Usunąć duplikację bootstrapu między `index.ts` a jobem.

### Task 3.1: Zdefiniować interfejs PipelineStep

Nowy plik: [`src/jobs/pipeline.types.ts`](src/jobs/pipeline.types.ts)

```typescript
export interface PipelineContext {
  db: Database.Database;
  sheets: sheets_v4.Sheets | null;
  spreadsheetId: string | null;
  errors: string[];
}

export interface PipelineStep<TInput, TOutput> {
  readonly name: string;
  execute(ctx: PipelineContext, input: TInput): Promise<TOutput>;
}
```

### Task 3.2: Wydzielić każdy krok do osobnej klasy

| Krok | Obecnie (linie w job.ts) | Nowa klasa |
|---|---|---|
| 1. Fetch news | 62-85 | `FetchNewsStep` → [`src/jobs/steps/fetch-news.step.ts`](src/jobs/steps/fetch-news.step.ts) |
| 2. Save to SQLite | 90-98 | `SaveRawNewsStep` → [`src/jobs/steps/save-raw-news.step.ts`](src/jobs/steps/save-raw-news.step.ts) |
| 3. Keyword filter | 103-112 | `KeywordFilterStep` → [`src/jobs/steps/keyword-filter.step.ts`](src/jobs/steps/keyword-filter.step.ts) |
| 4. Scoring | 117-128 | `ScoringStep` → [`src/jobs/steps/scoring.step.ts`](src/jobs/steps/scoring.step.ts) |
| 5. LLM classification | 133-168 | `ClassifyStep` → [`src/jobs/steps/classify.step.ts`](src/jobs/steps/classify.step.ts) |
| 6. Map to assets | 173-197 | `MapToAssetsStep` → [`src/jobs/steps/map-to-assets.step.ts`](src/jobs/steps/map-to-assets.step.ts) |
| 7. Save signals | 202-212 | `SaveSignalsStep` → [`src/jobs/steps/save-signals.step.ts`](src/jobs/steps/save-signals.step.ts) |
| 8. Google Sheets | 218-271 | `SheetsOutputStep` → [`src/jobs/steps/sheets-output.step.ts`](src/jobs/steps/sheets-output.step.ts) |

### Task 3.3: Przepisać `runMorningRadar` jako Pipeline

Nowy [`src/jobs/morning-radar.job.ts`](src/jobs/morning-radar.job.ts) — tylko orchestrator, bez logiki krok po kroku.

### Task 3.4: Usunąć duplikację bootstrapu

- `index.ts` pozostaje jako entry point z cronem
- `morning-radar.job.ts` traci swoją `main()` — job przyjmuje wszystko przez parametry
- Opcjonalnie: wyciągnąć `buildClassifiers()` i `buildFetchers()` do osobnego modułu [`src/bootstrap.ts`](src/bootstrap.ts)

### Diagram przepływu

```mermaid
flowchart LR
    subgraph Pipeline
        direction TB
        S1[Step 1: FetchNews] --> S2[Step 2: SaveRawNews]
        S2 --> S2a[Step 2a: Deduplicate]
        S2a --> S3[Step 3: KeywordFilter]
        S3 --> S4[Step 4: Scoring]
        S4 --> S5[Step 5: Classify]
        S5 --> S6[Step 6: MapToAssets]
        S6 --> S7[Step 7: SaveSignals]
        S7 --> S8[Step 8: SheetsOutput]
    end

    subgraph Context
        C[PipelineContext]
    end

    Pipeline -.->|collects errors| C
```

---

## Phase 4: Reszta

### Task 4.1: Abstrakcja w fetcherach

Nowy plik: [`src/fetchers/base.fetcher.ts`](src/fetchers/base.fetcher.ts)

```typescript
export abstract class BaseFetcher implements Fetcher {
  protected abstract doFetch(query: string): Promise<RawNewsItem[]>;

  async fetch(query: string): Promise<RawNewsItem[]> {
    const now = new Date().toISOString();
    try {
      const items = await this.doFetch(query);
      return items.map(item => ({
        ...item,
        id: item.id ?? uuidv4(),
        fetchedAt: now,
      }));
    } catch (err) {
      console.error(`[${this.constructor.name}] Fetch error:`, err);
      return [];
    }
  }
}
```

Oba fetchery rozszerzają `BaseFetcher` i implementują tylko `doFetch()`.

### Task 4.2: Abstrakcja w classifierach

Nowy plik: [`src/llm/base.classifier.ts`](src/llm/base.classifier.ts)

```typescript
export abstract class BaseLLMClassifier implements LLMClassifier {
  protected abstract callLLM(prompt: string): Promise<string>;

  async classify(news: RawNewsItem): Promise<EventClassification> {
    const prompt = buildClassificationPrompt(news);
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      try {
        const text = await this.callLLM(prompt);
        return parseClassificationResponse(text, news.id);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error(`[${this.constructor.name}] Attempt ${attempt}/${this.config.maxRetries} failed: ${lastError.message}`);
        if (attempt < this.config.maxRetries) {
          await delay(Math.min(1000 * Math.pow(2, attempt - 1), 10_000));
        }
      }
    }
    throw lastError ?? new Error(`All ${this.config.maxRetries} attempts failed`);
  }
}
```

Oba classifiery rozszerzają `BaseLLMClassifier` i implementują tylko `callLLM()`.

### Task 4.3: Sheets helper

Nowy plik: [`src/sheets/sheet-writer.ts`](src/sheets/sheet-writer.ts)

```typescript
export async function appendToSheet(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  tabName: string,
  header: string[],
  rows: (string | number | boolean)[][],
  range: string,
): Promise<AppendResult> {
  try {
    const isEmpty = await isSheetTabEmpty(sheets, spreadsheetId, tabName);
    const values = isEmpty ? [header, ...rows] : rows;

    if (values.length === 0) return { success: true };

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values },
    });

    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
```

Następnie uprościć [`append-events.ts`](src/sheets/append-events.ts), [`append-asset-map.ts`](src/sheets/append-asset-map.ts), [`append-morning-brief.ts`](src/sheets/append-morning-brief.ts) — każdy tylko definiuje HEADER i mapuje dane, a zapis robi przez `appendToSheet`.

---

## Kolejność wykonywania (todo)

```markdown
[x] Phase 1: Konfiguracja
  [x] 1.1 Rozszerzyć env schema
  [x] 1.2 Zaktualizować pliki kodu
  [x] 1.3 Usunąć duplikację Google News queries
  [x] 1.4 Dodać helper parsers.ts

[x] Phase 2: Dead code + bug
  [x] 2.1 Dodać deduplicate() do pipeline'u
  [x] 2.2 Naprawić return w Step 8

[x] Phase 3: Pipeline refactor
  [x] 3.1 Zdefiniować PipelineStep + PipelineContext
  [x] 3.2 Wydzielić 8 kroków do osobnych plików
  [x] 3.3 Przepisać runMorningRadar jako pipeline
  [x] 3.4 Usunąć duplikację bootstrapu

[x] Phase 4: Reszta
  [x] 4.1 BaseFetcher abstrakcja
  [x] 4.2 BaseLLMClassifier abstrakcja
  [x] 4.3 Sheets helper (appendToSheet)
  [x] 4.4 Uprościć 3 pliki sheets przez helper
```

---

## Ryzyka i uwagi

1. **Phase 1 (konfiguracja) jest warunkiem wstępnym** dla Phase 4.4 (keyword-y) i częściowo Phase 4.1-4.2 (model name, source priority). Rób to jako pierwsze.

2. **Phase 3 (pipeline) to największa zmiana** — wymaga przepisania `morning-radar.job.ts` od nowa. Najlepiej robić to po Phase 1 i 2, żeby nie mieszać zmian.

3. **Testy**: Są testy dla [`dedupe`](tests/filters/dedupe.test.ts), [`keyword-filter`](tests/filters/keyword-filter.test.ts), [`scoring`](tests/filters/scoring.test.ts), [`impact-rules`](tests/data/impact-rules.test.ts), [`models`](tests/data/models.test.ts). Po refactoringu testy powinny dalej przechodzić — jeśli nie, trzeba je zaktualizować.

4. **Brak testów dla joba i sheets** — to ryzyko. Warto rozważyć dodanie testów integracyjnych dla pipeline'u.
