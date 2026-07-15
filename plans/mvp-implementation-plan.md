# Morning Radar MVP — Plan Implementacji

## Decyzje projektowe (grill-with-docs)

| # | Decyzja | Wybór |
|---|---------|-------|
| 1 | Główna encja domeny | **RadarSignal** (nie EventEstimate) |
| 2 | Mapowanie reguł | **3-poziomowe**: exact → actor+theme → unmapped |
| 3 | Deduplikacja | **Cross-source** przez znormalizowany headline |
| 4 | Próg scoringowy | **score >= 3, max 30, bez minimum** |
| 5 | Google Sheets | **Check + create if missing, append if exists** |
| 6 | Błędy | **Kontynuuj, błąd jako adnotacja w MorningBrief** |
| 7 | Reaction Check | **Placeholder (not_checked) w MVP** |
| 8 | LLM Provider | **Gemini (start) → DeepSeek (fallback), adapter** |
| 9 | Scheduling | **node-cron tylko** |
| 10 | Testy | **Unit: filtry + reguły + walidacja modeli** |
| 11 | Yahoo Finance | **Pomiń w MVP** |
| 12 | SQLite | **Pełny audit trail: raw_news + radar_signals** |
| 13 | Źródła | **GDELT (OR query) + Google News RSS (3-5 fraz)** |

---

## Struktura projektu

```
news-summary/
├── src/
│   ├── config/
│   │   ├── env.ts              # Zmienne środowiskowe + walidacja zod
│   │   └── queries.ts          # Lista zapytań GDELT + Google News RSS
│   ├── data/
│   │   ├── models.ts           # Wszystkie typy i zody (Actor, Theme, itd.)
│   │   └── impact-rules.ts     # Reguły mapowania (aktor+temat→aktywa)
│   ├── fetchers/
│   │   ├── types.ts            # Interfejs Fetcher
│   │   ├── gdelt.fetcher.ts    # GDELT API (jedno OR query)
│   │   └── google-news-rss.fetcher.ts  # Google News RSS (3-5 fraz)
│   ├── filters/
│   │   ├── keyword-filter.ts   # Filtrowanie po aktorach i tematach
│   │   ├── scoring.ts          # Scoring przed LLM
│   │   └── dedupe.ts           # Deduplikacja cross-source
│   ├── llm/
│   │   ├── types.ts            # Interfejs LLMClassifier
│   │   ├── gemini.classifier.ts    # Implementacja Gemini
│   │   └── deepseek.classifier.ts  # Implementacja DeepSeek (fallback)
│   ├── mapping/
│   │   └── map-event-to-assets.ts  # Silnik reguł (3-poziomowy)
│   ├── storage/
│   │   ├── sqlite.ts           # Init DB + migracje
│   │   └── processed-news.repository.ts  # CRUD dla raw_news + radar_signals
│   ├── sheets/
│   │   ├── google-sheets.client.ts    # Auth + init arkusza/zakładek
│   │   ├── append-events.ts           # Dopisz do zakładki Events
│   │   ├── append-asset-map.ts        # Dopisz do zakładki AssetMap
│   │   └── append-morning-brief.ts    # Dopisz do zakładki MorningBrief
│   ├── jobs/
│   │   └── morning-radar.job.ts  # Główny pipeline (8 kroków)
│   └── index.ts               # Entry point z node-cron
├── tests/
│   ├── filters/
│   │   ├── keyword-filter.test.ts
│   │   ├── scoring.test.ts
│   │   └── dedupe.test.ts
│   ├── data/
│   │   └── impact-rules.test.ts  # Spójność reguł, brak duplikatów
│   └── models.test.ts         # Walidacja zod
├── data/
│   └── radar.sqlite           # Lokalna baza (gitignored)
├── docs/
│   └── adr/                   # ADR gdy potrzebne
├── .env.example
├── package.json
├── tsconfig.json
├── CONTEXT.md                 # Język domeny
└── README.md
```

---

## Pipeline aplikacji (8 kroków)

```mermaid
flowchart TD
    A[Start 7:00 CET] --> B[Krok 1: Fetch newsów]
    B --> C[Krok 2: Deduplikacja]
    C --> D[Krok 3: Filtr keywordów]
    D --> E[Krok 4: Scoring przed LLM]
    E --> F[Krok 5: Klasyfikacja LLM]
    F --> G[Krok 6: Mapowanie regułowe]
    G --> H[Krok 7: Reaction check]
    H --> I[Krok 8: Zapis do Google Sheets]
    I --> J[Koniec]

    B --> B1[GDELT OR query]
    B --> B2[Google News RSS 3-5 fraz]
    B --> B3[Zapis do SQLite raw_news]

    F --> F1[Gemini structured outputs]
    F1 --> F2[Fallback DeepSeek]
    F2 --> F3[Zapis klasyfikacji]

    G --> G1[Próba exact match]
    G1 --> G2[Fallback actor+theme]
    G2 --> G3[UnmappedSignal]
    G3 --> G4[Zapis do radar_signals]

    I --> I1[Events]
    I --> I2[AssetMap]
    I --> I3[MorningBrief max 10]
```

---

## Etapy implementacji

### Etap 1: Projekt + podstawy
- Inicjalizacja projektu: package.json, tsconfig.json, .env.example
- Modele danych (models.ts) z zod
- Reguły mapowania (impact-rules.ts)
- Konfiguracja (env.ts, queries.ts)
- SQLite init + migracje
- Repozytorium SQLite (CRUD)

### Etap 2: Fetchowanie + filtrowanie
- Interfejs Fetcher
- GDELT fetcher (jedno OR query, ostatnie 24h)
- Google News RSS fetcher (3-5 fraz)
- Keyword filter (aktorzy + tematy)
- Scoring (punktacja przed LLM)
- Deduplikacja (cross-source, znormalizowany headline)

### Etap 3: LLM + mapowanie
- Interfejs LLMClassifier
- Gemini classifier (structured outputs)
- DeepSeek classifier (fallback)
- Silnik reguł (3-poziomowe mapowanie: exact → actor+theme → unmapped)
- Zapis radar_signals do SQLite

### Etap 4: Google Sheets
- Google Sheets client (auth service account)
- Init arkusza (sprawdź/utwórz zakładki)
- Append Events
- Append AssetMap
- Append MorningBrief (ranking: isMarketRelevant → eventStrength → novelty, max 10)

### Etap 5: Pipeline + cron
- morning-radar.job.ts (8 kroków z obsługą błędów)
- index.ts z node-cron (codziennie 7:00 CET)
- Testy: filtry, reguły, walidacja modeli
- README

---

## SQLite schema

```sql
CREATE TABLE raw_news (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  published_at TEXT NOT NULL,
  snippet TEXT,
  fetched_at TEXT NOT NULL,
  prefilter_score INTEGER DEFAULT 0,
  processing_status TEXT DEFAULT 'pending'
);

CREATE TABLE radar_signals (
  id TEXT PRIMARY KEY,
  raw_news_id TEXT NOT NULL,
  classification_json TEXT NOT NULL,
  impacts_json TEXT,
  rule_match_type TEXT,  -- 'exact' | 'actor_theme' | 'unmapped'
  matched_rule_id TEXT,
  signal_score REAL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (raw_news_id) REFERENCES raw_news(id)
);

CREATE INDEX idx_raw_news_url ON raw_news(url);
CREATE INDEX idx_raw_news_status ON raw_news(processing_status);
CREATE INDEX idx_radar_signals_created ON radar_signals(created_at);
```

---

## Zmienne środowiskowe (.env)

```env
# LLM
GEMINI_API_KEY=
DEEPSEEK_API_KEY=
LLM_PRIMARY_PROVIDER=gemini
LLM_FALLBACK_PROVIDER=deepseek

# Google Sheets
GOOGLE_SHEETS_SPREADSHEET_ID=
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_PRIVATE_KEY=

# Konfiguracja
TIMEZONE=Europe/Warsaw
CRON_SCHEDULE=0 7 * * 1-5
MAX_LLM_NEWS=30
MAX_BRIEF_ROWS=10
SQLITE_PATH=./data/radar.sqlite

# Źródła (opcjonalne override)
GDELT_MAX_RESULTS=250
GOOGLE_NEWS_QUERIES=Trump%20tariff,Trump%20China,Musk%20Tesla
```

---

## Skrypty npm

```json
{
  "scripts": {
    "dev": "tsx src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "morning": "tsx src/jobs/morning-radar.job.ts",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

---

## Observability (MVP)

- **Logger**: console.log na start (pino opcjonalnie później)
- **Każdy krok pipeline'u**: loguje ile newsów weszło/wyszło
- **Błędy**: log + adnotacja w MorningBrief
- **SQLite**: pełna historia do audytu