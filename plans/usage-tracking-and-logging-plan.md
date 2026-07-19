# Usage Tracking + Pipeline Logger — Plan Implementacji

## Cel

Dodać do Morning Radar dwa mechanizmy:
1. **Usage Tracking** — śledzenie limitów zapytań i spalonych tokenów dla API zewnętrznych
2. **Pipeline Logger** — przechwytywanie i trwałe zapisywanie błędów ze wszystkich kroków pipeline'u

---

## Część 1: Usage Tracking

### Mapa usług zewnętrznych

| Usługa | Koszt | Tokeny? | Limit | Obecne trackowanie |
|--------|-------|---------|-------|-------------------|
| **Gemini API** | Płatny ($0.10/M wejść, $0.40/M wyjść) | ✅ `usageMetadata` w SDK | 60 RPM (free tier) | ❌ Ignorowane |
| **DeepSeek API** | Płatny ($0.27/M wejść, $1.10/M wyjść) | ✅ `usage` w response body | ~500 RPM | ❌ Ignorowane |
| **GDELT API** | Darmowy | ❌ Nie | ~20 req/min | ❌ Tylko timeout 15s |
| **Google News RSS** | Darmowy | ❌ Nie | Nieformalny throttle | ❌ Tylko catch |
| **Google Sheets API** | Darmowy (limit 60 req/60s) | ❌ Nie | 60 req/60s per user | ❌ Brak |

> **RPM** = Requests Per Minute — limit szybkości, nie koszt. Pipeline (30 newsów) jest daleko od tych limitów.
>
> **Tokeny** = za to się płaci. Koszt jednego pipeline'u: ~$0.003 (Gemini) + $0.0003 (DeepSeek fallback) = **~$0.07/miesiąc**.

### Task 1.1: Nowa tabela `usage_log` w SQLite

**Plik**: [`src/storage/sqlite.ts`](src/storage/sqlite.ts:19)

Dodać do `initDatabase()`:

```sql
CREATE TABLE IF NOT EXISTS usage_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service TEXT NOT NULL,              -- 'gemini', 'deepseek', 'gdelt', 'google_news_rss', 'google_sheets'
  operation TEXT NOT NULL,            -- 'classify', 'fetch', 'append_events', 'append_asset_map', 'append_brief'
  prompt_tokens INTEGER DEFAULT 0,
  completion_tokens INTEGER DEFAULT 0,
  total_tokens INTEGER DEFAULT 0,
  http_status INTEGER,
  error TEXT,
  duration_ms INTEGER,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_usage_log_service ON usage_log(service);
CREATE INDEX IF NOT EXISTS idx_usage_log_created ON usage_log(created_at);
```

### Task 1.2: Nowy moduł `src/usage/tracker.ts`

```typescript
export interface UsageRecord {
  service: string;
  operation: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  httpStatus?: number;
  error?: string;
  durationMs: number;
}

export interface TokenSummary {
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  requestCount: number;
}

export class UsageTracker {
  constructor(private db: Database.Database) {}

  /** Zapisz pojedynczy rekord użycia API */
  record(record: UsageRecord): void {
    // INSERT INTO usage_log ...
  }

  /** Suma tokenów w ostatnim oknie czasowym (w minutach) */
  getTokenUsage(service: string, windowMinutes: number): TokenSummary {
    // SELECT SUM(prompt_tokens), SUM(completion_tokens), SUM(total_tokens), COUNT(*)
    // FROM usage_log WHERE service = ? AND created_at >= ?
  }

  /** Liczba requestów w ostatnim oknie */
  getRequestCount(service: string, windowMinutes: number): number {
    // SELECT COUNT(*) FROM usage_log WHERE service = ? AND created_at >= ?
  }

  /** Czy osiągnięto miękki limit (domyślnie 80%)? */
  isNearLimit(service: string, maxRPM: number, thresholdPercent?: number): boolean {
    const rpm = this.getRequestCount(service, 1);
    const threshold = thresholdPercent ?? 80;
    return rpm >= maxRPM * (threshold / 100);
  }

  /** Wyświetl podsumowanie na koniec pipeline'u */
  printSummary(): void {
    // Pobiera agregaty z ostatnich 24h
    // console.table z: Service | Requests | Prompt Tokens | Completion Tokens | Total Tokens | Est. Cost
  }
}
```

### Task 1.3: Nowy moduł `src/usage/rate-limit-guard.ts`

```typescript
export interface RateLimitConfig {
  service: string;
  maxRPM: number;
  maxTPM?: number;  // tokens per minute
}

export class RateLimitGuard {
  constructor(
    private tracker: UsageTracker,
    private limits: RateLimitConfig[],
  ) {}

  /** Sprawdź czy można wykonać request — rzuca jeśli limit osiągnięty */
  async check(service: string): Promise<void> {
    const limit = this.limits.find(l => l.service === service);
    if (!limit) return;

    const rpm = this.tracker.getRequestCount(service, 1);
    if (rpm >= limit.maxRPM * 0.8) {
      console.warn(`⚠️ [RateLimit] ${service}: ${rpm}/${limit.maxRPM} RPM — blisko limitu`);
    }
    if (rpm >= limit.maxRPM) {
      throw new Error(`🚫 [RateLimit] ${service}: osiągnięto limit ${limit.maxRPM} RPM`);
    }

    if (limit.maxTPM) {
      const tpm = this.tracker.getTokenUsage(service, 1);
      if (tpm.totalTokens >= limit.maxTPM * 0.8) {
        console.warn(`⚠️ [RateLimit] ${service}: ${tpm.totalTokens}/${limit.maxTPM} TPM — blisko limitu`);
      }
    }
  }
}
```

### Task 1.4: Modyfikacja `DeepSeekClassifier` — wyciągnij `usage`

**Plik**: [`src/llm/deepseek.classifier.ts`](src/llm/deepseek.classifier.ts:62)

Rozszerzyć typ response o `usage`:

```typescript
const data = (await response.json()) as {
  choices?: { message?: { content?: string } }[];
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
};
```

Po udanym parsowaniu, przekazać `usage` do `UsageTracker.record()`.

### Task 1.5: Modyfikacja `GeminiClassifier` — wyciągnij `usageMetadata`

**Plik**: [`src/llm/gemini.classifier.ts`](src/llm/gemini.classifier.ts:34)

```typescript
const result = await this.model.generateContent(prompt);
const usage = result.response.usageMetadata;
// usage.promptTokenCount, usage.candidatesTokenCount, usage.totalTokenCount
```

Przekazać do `UsageTracker.record()`.

### Task 1.6: Modyfikacja fetcherów — loguj request count

**Pliki**:
- [`src/fetchers/gdelt.fetcher.ts`](src/fetchers/gdelt.fetcher.ts:23)
- [`src/fetchers/google-news-rss.fetcher.ts`](src/fetchers/google-news-rss.fetcher.ts:32)

Po każdym fetch: `UsageTracker.record({ service: 'gdelt'|'google_news_rss', operation: 'fetch', httpStatus: response.status, durationMs })`

### Task 1.7: Modyfikacja Google Sheets — loguj request count

**Plik**: [`src/sheets/google-sheets.client.ts`](src/sheets/google-sheets.client.ts:25)

Po każdym wywołaniu API Sheets: `UsageTracker.record({ service: 'google_sheets', operation, httpStatus, durationMs })`

### Task 1.8: Nowe zmienne env

**Plik**: [`src/config/env.ts`](src/config/env.ts:10)

```typescript
// Usage tracking
ENABLE_USAGE_TRACKING: z.boolean().default(true),
USAGE_WARN_AT_PERCENT: z.coerce.number().min(0).max(100).default(80),
LLM_MONTHLY_BUDGET_USD: z.coerce.number().positive().default(10),
```

---

## Część 2: Pipeline Logger

### Problem

Obecnie błędy są zbierane w `ctx.errors: string[]` (w pamięci) i drukowane na koniec. Jeśli pipeline crashuje między krokami, błędy są tracone. Nie ma też:
- Persystencji błędów między uruchomieniami
- Poziomowania (info/warn/error)
- Kontekstu (który krok, który news, timestamp)
- Logów do pliku

### Task 2.1: Nowa tabela `pipeline_log` w SQLite

**Plik**: [`src/storage/sqlite.ts`](src/storage/sqlite.ts:19)

```sql
CREATE TABLE IF NOT EXISTS pipeline_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,               -- UUID całego uruchomienia pipeline'u
  step_name TEXT NOT NULL,            -- 'FetchNews', 'Classify', 'SheetsOutput', itp.
  level TEXT NOT NULL DEFAULT 'info', -- 'info', 'warn', 'error'
  message TEXT NOT NULL,
  news_id TEXT,                       -- opcjonalnie: ID newsa który wywołał błąd
  error_type TEXT,                    -- opcjonalnie: klasa błędu (np. 'APIError', 'ValidationError')
  stack_trace TEXT,                   -- opcjonalnie: stack trace
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pipeline_log_run ON pipeline_log(run_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_log_step ON pipeline_log(step_name);
CREATE INDEX IF NOT EXISTS idx_pipeline_log_level ON pipeline_log(level);
```

### Task 2.2: Nowy moduł `src/usage/pipeline-logger.ts`

```typescript
export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  runId: string;
  stepName: string;
  level: LogLevel;
  message: string;
  newsId?: string;
  errorType?: string;
  stackTrace?: string;
}

export class PipelineLogger {
  public readonly runId: string;

  constructor(private db: Database.Database) {
    this.runId = crypto.randomUUID();
  }

  /** Zapisz wpis logu do SQLite */
  log(entry: Omit<LogEntry, 'runId'>): void {
    // INSERT INTO pipeline_log ...
    // Równocześnie console.log z [runId:xx] prefixem
  }

  info(stepName: string, message: string, meta?: object): void {
    this.log({ stepName, level: 'info', message, ...meta });
  }

  warn(stepName: string, message: string, meta?: object): void {
    this.log({ stepName, level: 'warn', message, ...meta });
  }

  error(stepName: string, message: string, meta?: object): void {
    this.log({ stepName, level: 'error', message, ...meta });
  }

  /** Pobierz błędy z ostatniego uruchomienia */
  getRunErrors(runId: string): LogEntry[] {
    // SELECT * FROM pipeline_log WHERE run_id = ? AND level = 'error' ORDER BY created_at
  }

  /** Pobierz statystyki błędów (ile błędów na krok) */
  getErrorSummary(runId: string): Array<{ stepName: string; count: number }> {
    // SELECT step_name, COUNT(*) FROM pipeline_log WHERE run_id = ? AND level = 'error' GROUP BY step_name
  }

  /** Wyświetl podsumowanie błędów na koniec pipeline'u */
  printErrorSummary(): void {
    const errors = this.getErrorSummary(this.runId);
    if (errors.length === 0) {
      console.log('✅ No errors in this run');
    } else {
      console.error(`❌ Errors (${errors.reduce((a, b) => a + b.count, 0)} total):`);
      for (const e of errors) {
        console.error(`  - ${e.stepName}: ${e.count} error(s)`);
      }
    }
  }
}
```

### Task 2.3: Modyfikacja `PipelineContext` — dodaj logger

**Plik**: [`src/jobs/pipeline.types.ts`](src/jobs/pipeline.types.ts:11)

```typescript
import type { PipelineLogger } from "../usage/pipeline-logger.js";

export interface PipelineContext {
  db: Database.Database;
  fetchers: Fetcher[];
  primaryClassifier: LLMClassifier;
  fallbackClassifier: LLMClassifier;
  sheets: sheets_v4.Sheets | null;
  spreadsheetId: string | null;
  errors: string[];
  logger: PipelineLogger;           // ← NOWE
}
```

### Task 2.4: Modyfikacja `runMorningRadar` — inicjalizuj logger i wrapuj kroki

**Plik**: [`src/jobs/morning-radar.job.ts`](src/jobs/morning-radar.job.ts:14)

```typescript
export async function runMorningRadar(
  deps: BootstrapResult,
  steps: PipelineStep[],
): Promise<void> {
  const logger = new PipelineLogger(deps.db);

  const ctx: PipelineContext = {
    ...deps,
    errors: [],
    logger,                          // ← NOWE
  };

  const state: PipelineState = { ... };

  logger.info('Pipeline', 'Starting Morning Radar pipeline');

  for (const step of steps) {
    const startTime = Date.now();
    try {
      logger.info(step.name, 'Starting step');
      await step.execute(ctx, state);
      logger.info(step.name, `Completed in ${Date.now() - startTime}ms`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      ctx.errors.push(`Step "${step.name}" failed: ${msg}`);
      logger.error(step.name, `Failed: ${msg}`, {
        errorType: err instanceof Error ? err.constructor.name : 'Unknown',
        stackTrace: err instanceof Error ? err.stack : undefined,
      });
    }
  }

  // Podsumowanie
  logger.printErrorSummary();

  // Użycie API (jeśli włączone)
  if (ctx.usageTracker) {
    ctx.usageTracker.printSummary();
  }
}
```

### Task 2.5: Modyfikacja wszystkich kroków pipeline'u — używaj loggera

**Pliki**: wszystkie w [`src/jobs/steps/`](src/jobs/steps/)

Zamiast `console.log` / `console.error`, używać `ctx.logger.info()` / `ctx.logger.error()`.

Przykład dla [`fetch-news.step.ts`](src/jobs/steps/fetch-news.step.ts:10):

```typescript
ctx.logger.info('FetchNews', `Fetching from ${ctx.fetchers.length} sources`);

const results = await Promise.allSettled(
  ctx.fetchers.map((f) => f.fetch("")),
);

for (const result of results) {
  if (result.status === "fulfilled") {
    state.allNews.push(...result.value);
  } else {
    const reason = result.reason instanceof Error
      ? result.reason.message
      : String(result.reason);
    ctx.errors.push(`Fetch error: ${reason}`);
    ctx.logger.error('FetchNews', `Fetcher error: ${reason}`);
  }
}

ctx.logger.info('FetchNews', `Fetched ${state.allNews.length} total news items`);
```

---

## Szacowany koszt implementacji

| Komponent | Nowe pliki | Modyfikowane pliki | Linii kodu |
|-----------|-----------|-------------------|------------|
| Usage Tracking | 2 (`tracker.ts`, `rate-limit-guard.ts`) | 6 | ~200 |
| Pipeline Logger | 1 (`pipeline-logger.ts`) | ~10 | ~150 |
| **Razem** | **3** | **~12** | **~350** |

## Kolejność implementacji

```mermaid
flowchart LR
    A[1. Tabele SQLite] --> B[2. PipelineLogger]
    B --> C[3. Wstrzyknij logger do PipelineContext]
    C --> D[4. Migruj kroki na logger]
    D --> E[5. UsageTracker]
    E --> F[6. RateLimitGuard]
    F --> G[7. Podłącz do classifierów]
    G --> H[8. Podłącz do fetcherów + sheets]
    H --> I[9. Podsumowanie na koniec pipeline'u]
```

1. **Tabele SQLite** — `usage_log` + `pipeline_log` w `initDatabase()`
2. **PipelineLogger** — moduł, testy
3. **Wstrzyknięcie** — `PipelineContext.logger`, inicjalizacja w `runMorningRadar()`
4. **Migracja kroków** — zamiana `console.log` → `ctx.logger.*` we wszystkich 9 krokach
5. **UsageTracker** — moduł, testy
6. **RateLimitGuard** — moduł, testy
7. **Classifiery** — wyciągnięcie tokenów z response
8. **Fetchery + Sheets** — logowanie request count
9. **Podsumowanie** — `printSummary()` na koniec pipeline'u
