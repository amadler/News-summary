# Morning Radar 📡

> AI-powered news aggregation and market impact analysis — MVP.

Morning Radar zbiera newsy z GDELT i Google News RSS, filtruje je pod kątem kluczowych aktorów i tematów (MVP: Trump, Musk, Chiny, Fed, ropa, crypto), klasyfikuje przez LLM (Gemini → DeepSeek fallback), mapuje na instrumenty finansowe przez silnik reguł, i zapisuje wyniki do Google Sheets + SQLite.

---

## Architektura

```
                   ┌──────────────┐
                   │  GDELT API   │
                   │  Google News │
                   │  RSS         │
                   └──────┬───────┘
                          │ fetch()
                          ▼
                   ┌──────────────┐
                   │  Step 1      │  Fetch news
                   │  Fetchers    │
                   └──────┬───────┘
                          │
                          ▼
                   ┌──────────────┐
                   │  Step 2      │  Save to SQLite
                   │  SQLite      │  (raw_news)
                   └──────┬───────┘
                          │
                          ▼
                   ┌──────────────┐
                   │  Step 3      │  Keyword filter
                   │  Filters     │  (actor + theme)
                   └──────┬───────┘
                          │
                          ▼
                   ┌──────────────┐
                   │  Step 4      │  Scoring
                   │  rankAndCap  │  (>= 3, max 30)
                   └──────┬───────┘
                          │
                          ▼
                   ┌──────────────┐
                   │  Step 5      │  LLM classification
                   │  Gemini  →   │  (fallback DeepSeek)
                   │  DeepSeek    │
                   └──────┬───────┘
                          │
                          ▼
                   ┌──────────────┐
                   │  Step 6      │  Rule engine
                   │  mapEvent    │  (3-level mapping)
                   │  ToAssets    │
                   └──────┬───────┘
                          │
                          ▼
                   ┌──────────────┐
                   │  Step 7      │  Save signals
                   │  SQLite      │  (radar_signals)
                   └──────┬───────┘
                          │
                          ▼
                   ┌──────────────┐
                   │  Step 8      │  Google Sheets
                   │  Events,     │  (3 zakładki)
                   │  AssetMap,   │
                   │  MorningBrief│
                   └──────────────┘
```

---

## Wymagania

- [Node.js](https://nodejs.org/) 22+ (wymagany dla `native fetch`)
- [npm](https://www.npmjs.com/)

---

## Instalacja

```bash
# 1. Sklonuj repozytorium
git clone <repo-url>
cd morning-radar

# 2. Zainstaluj zależności
npm install

# 3. Skopiuj i skonfiguruj zmienne środowiskowe
cp .env.example .env
# Edytuj .env — uzupełnij klucze API (patrz sekcja poniżej)

# 4. Uruchom typecheck
npm run typecheck
```

---

## Zmienne środowiskowe

| Zmienna | Wymagana | Domyślna | Opis |
|---------|----------|----------|------|
| `GEMINI_API_KEY` | ✅* | — | Klucz API Google Gemini |
| `DEEPSEEK_API_KEY` | ✅* | — | Klucz API DeepSeek |
| `LLM_PRIMARY_PROVIDER` | — | `gemini` | Primary LLM (`gemini` lub `deepseek`) |
| `LLM_FALLBACK_PROVIDER` | — | `deepseek` | Fallback LLM (`gemini` lub `deepseek`) |
| `GOOGLE_SHEETS_SPREADSHEET_ID` | — | — | ID spreadsheetu Google Sheets |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | — | — | Email Service Account |
| `GOOGLE_PRIVATE_KEY` | — | — | Prywatny klucz Service Account |
| `TIMEZONE` | — | `Europe/Warsaw` | Strefa czasowa dla cron |
| `CRON_SCHEDULE` | — | `0 7 * * 1-5` | Schedule cron (dni powszednie 7:00) |
| `MAX_LLM_NEWS` | — | `30` | Maksymalna liczba newsów do LLM |
| `MAX_BRIEF_ROWS` | — | `10` | Maksymalna liczba wierszy w MorningBrief |
| `SQLITE_PATH` | — | `./data/radar.sqlite` | Ścieżka do pliku bazy SQLite |
| `GDELT_MAX_RESULTS` | — | `250` | Maksymalna liczba wyników GDELT |
| `GOOGLE_NEWS_QUERIES` | — | `Trump tariff,Trump China,Musk Tesla` | Zapytania Google News RSS |

*Wymagany przynajmniej jeden klucz API (Gemini lub DeepSeek).

---

## Uruchomienie

```bash
# Tryb developerski (uruchom raz)
npm run dev

# Uruchom pipeline raz (bez cron)
npm run morning

# Produkcja (build + start)
npm run build
npm start

# Testy
npm test
npm run test:watch   # watch mode

# Typecheck
npm run typecheck
```

---

## Struktura projektu

```
src/
├── config/
│   ├── env.ts              # Walidacja zmiennych środowiskowych (zod)
│   └── queries.ts          # Zapytania GDELT i Google News RSS
├── data/
│   ├── models.ts           # Typy i schematy zod (domena)
│   └── impact-rules.ts     # Reguły mapowania (actor+theme → assets)
├── fetchers/
│   ├── types.ts            # Interfejs Fetcher, priorytety źródeł
│   ├── gdelt.fetcher.ts    # GDELT API fetcher
│   └── google-news-rss.fetcher.ts  # Google News RSS fetcher
├── filters/
│   ├── keyword-filter.ts   # Filtr słów kluczowych
│   ├── scoring.ts          # Scoring + rankAndCap
│   └── dedupe.ts           # Deduplikacja (URL + headline)
├── llm/
│   ├── types.ts            # Interfejs LLMClassifier
│   ├── schemas.ts          # Prompt + parsowanie odpowiedzi LLM
│   ├── gemini.classifier.ts   # Gemini classifier
│   └── deepseek.classifier.ts # DeepSeek classifier
├── mapping/
│   └── map-event-to-assets.ts  # Silnik reguł (3-poziomowy)
├── sheets/
│   ├── google-sheets.client.ts # Auth + init
│   ├── append-events.ts        # Zapis do zakładki Events
│   ├── append-asset-map.ts     # Zapis do zakładki AssetMap
│   ├── append-morning-brief.ts # Zapis do zakładki MorningBrief
│   └── index.ts                # Barrel export
├── storage/
│   ├── sqlite.ts                # Inicjalizacja bazy + tabele
│   └── processed-news.repository.ts  # CRUD dla raw_news i radar_signals
├── jobs/
│   └── morning-radar.job.ts    # Pipeline (8 kroków)
└── index.ts                    # Entry point (node-cron)
tests/
├── filters/
│   ├── keyword-filter.test.ts
│   ├── scoring.test.ts
│   └── dedupe.test.ts
└── data/
    ├── impact-rules.test.ts
    └── models.test.ts
```

---

## Jak dodać nowe źródło

1. Utwórz nowy plik w `src/fetchers/`, np. `newsapi.fetcher.ts`
2. Zaimplementuj interfejs [`Fetcher`](src/fetchers/types.ts) z metodą `fetch(query: string): Promise<RawNewsItem[]>`
3. Dodaj priorytet źródła w [`SOURCE_PRIORITY`](src/fetchers/types.ts) w `types.ts`
4. Dodaj instancję fetchera w [`src/index.ts`](src/index.ts) w tablicy `fetchers`

```typescript
// src/fetchers/newsapi.fetcher.ts
import { v4 as uuidv4 } from "uuid";
import type { RawNewsItem } from "../data/models.js";
import type { Fetcher } from "./types.js";

export class NewsApiFetcher implements Fetcher {
  async fetch(query: string): Promise<RawNewsItem[]> {
    // ... implementacja
  }
}
```

---

## Jak dodać nową regułę

1. Otwórz [`src/data/impact-rules.ts`](src/data/impact-rules.ts)
2. Dodaj nowy obiekt do tablicy `impactRules`:

```typescript
{
  id: "trump_china_trade_escalation",  // unikalne ID
  actor: "Trump",
  theme: "china_trade",
  action: "escalation",
  minStrength: 3,                      // minimalny eventStrength
  description: "Trump escalates China trade tensions.",
  impacts: [
    {
      asset: "SPY",
      assetClass: "equity_index",
      expectedDirection: "down",
      confidence: 3,
      horizon: "hours",
      reason: "Trade tensions escalate",
    },
  ],
}
```

3. Silnik reguł automatycznie dopasuje w 3 poziomach:
   - **Exact match** — actor + theme + action
   - **Fallback** — actor + theme (bez akcji)
   - **Unmapped** — brak reguły

---

## Google Sheets konfiguracja

1. **Utwórz Service Account** w [Google Cloud Console](https://console.cloud.google.com/)
2. **Generuj klucz** (JSON) → zapisz `client_email` i `private_key`
3. **Udostępnij spreadsheet** dla `client_email` (Edytor)
4. Uzupełnij `.env`:
   ```
   GOOGLE_SHEETS_SPREADSHEET_ID=<ID-spreadsheeta>
   GOOGLE_SERVICE_ACCOUNT_EMAIL=<client_email>
   GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   ```

**Wymagane zakładki** (tworzone automatycznie):
- `Events` — listowanie wszystkich sygnałów
- `AssetMap` — mapowanie na instrumenty
- `MorningBrief` — ranking top 10

Jeśli brak konfiguracji Sheets, pipeline działa bez Sheets (krok 8 pomijany).

---

## LLM konfiguracja

**Gemini (primary):**
- Zdobądź klucz API: https://aistudio.google.com/apikey
- Model: `gemini-2.0-flash` (structured output JSON)

**DeepSeek (fallback):**
- Zdobądź klucz API: https://platform.deepseek.com/
- Model: `deepseek-chat` (JSON mode)
- Fallback uruchamiany automatycznie jeśli Gemini zwróci błąd

---

## Usage Tracking & Pipeline Logger

Pipeline zapisuje dwa rodzaje danych do SQLite:

### `usage_log` — każde wywołanie API

```sql
-- Podsumowanie użycia w ostatnich 24h
SELECT service,
       COUNT(*) AS requests,
       SUM(prompt_tokens) AS prompt_tokens,
       SUM(completion_tokens) AS completion_tokens,
       SUM(total_tokens) AS total_tokens
FROM usage_log
WHERE created_at >= datetime('now', '-1 day')
GROUP BY service
ORDER BY requests DESC;

-- Ostatnie 20 błędów API
SELECT service, operation, error, duration_ms, created_at
FROM usage_log
WHERE error IS NOT NULL
ORDER BY created_at DESC
LIMIT 20;

-- Koszt LLM w ostatnich 7 dniach
SELECT date(created_at) AS day,
       service,
       SUM(prompt_tokens) AS prompt_tokens,
       SUM(completion_tokens) AS completion_tokens
FROM usage_log
WHERE service IN ('gemini', 'deepseek')
  AND created_at >= datetime('now', '-7 days')
GROUP BY day, service
ORDER BY day DESC;
```

### `pipeline_log` — logi z każdego kroku pipeline'u

```sql
-- Błędy z ostatniego uruchomienia
SELECT step_name, level, message, created_at
FROM pipeline_log
WHERE run_id = (SELECT run_id FROM pipeline_log ORDER BY created_at DESC LIMIT 1)
  AND level = 'error'
ORDER BY created_at;

-- Statystyki błędów na krok
SELECT step_name, COUNT(*) AS errors
FROM pipeline_log
WHERE level = 'error'
GROUP BY step_name
ORDER BY errors DESC;
```

**Uwaga**: Podsumowanie (`printSummary()`) wyświetla się tylko w konsoli. Surowe dane są zawsze w `usage_log`. Jeśli potrzebujesz trwałych agregatów dziennych — to niskopriorytetowy feature na backlogu.

---

## Cron schedule

Domyślnie pipeline uruchamia się:
- **Dni powszednie (pon-pt) o 7:00** czasu `Europe/Warsaw`

Zmiana przez `CRON_SCHEDULE` w `.env`:
```
CRON_SCHEDULE=0 8 * * 1-5   # pon-pt 8:00
CRON_SCHEDULE=0 7 * * *     # codziennie 7:00
```

Format: standard cron (`minuta godzina dzień-miesiąca miesiąc dzień-tygodnia`)

---

## DoD checklist

- [x] 8 kroków pipeline'u (fetch → SQLite → filtr → scoring → LLM → mapping → SQLite → Sheets)
- [x] Każdy krok z obsługą błędów (kontynuacja mimo błędu)
- [x] Logowanie: ile weszło, ile wyszło, ile błędów
- [x] node-cron schedule z `CRON_SCHEDULE` env
- [x] Graceful shutdown (SIGINT/SIGTERM)
- [x] Testy jednostkowe: keyword-filter, scoring, dedupe, impact-rules, models
- [x] `npm run typecheck` — zero błędów
- [x] `npm test` — wszystkie testy przechodzą
- [x] README z opisem, architekturą, instrukcją

---

## Licencja

MIT — użyj, modyfikuj, dziel się.