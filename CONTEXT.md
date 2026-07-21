# Morning Radar — Język Domeny (Ubiquitous Language)

## Pipeline Framework (rdzeń aplikacji)

### SchemaDefinition
Interfejs kontraktu, który każdy research topic musi implementować.
Definiuje kompletny pipeline dla jednego tematu: źródła, filtrowanie,
ekstrakcję LLM, transformację, storage i output.
Każda schema = osobny plik TypeScript w katalogu `schemas/`.

### Schema name
Unikalna nazwa schemy, używana jako identyfikator w CLI.
Np. `morning-radar`, `fedeveloper_work_search`, `gpu-price-tracker`.
Wywołanie: `npm run morning <schema-name>`.

### Pipeline 4-fazowy
Generyczny przepływ danych, wspólny dla wszystkich schem:
1. **Fetch** — pobierz surowe dane ze źródeł
2. **Filter & Score** — przefiltruj i punktuj (opcjonalne)
3. **Extract** — LLM wyciąga strukturalne dane według schemy
4. **Output** — zapisz do bazy i wyślij do Sheets

### Schema SQLite
Każda schema ma własną bazę SQLite: `./data/{schema-name}.db`.
Zawiera zarówno dane schemy, jak i usage tracking.
Brak współdzielonej bazy — agregacja po schema-name.

### Schema Agent
LLM agent, który przez konwersację zbiera wymagania i generuje
plik schemy. Pyta o źródła, model danych, kryteria scoringu
i format outputu. Wynikiem jest kompletny plik TypeScript.

### Schema Template
Plik `schemas/__template__.ts` z komentarami `// TODO:` .
Agent wypełnia template, TypeScript + runtime walidacja
sprawdzają poprawność.

---

## Domain-specific: Radar Financial (obecny pipeline)

### RadarSignal
Główna encja domeny finansowej. RadarSignal to wynik pełnego pipeline'u:
raw news → klasyfikacja → mapowanie na aktywa → sprawdzenie reakcji.
Reprezentuje obserwację wartą uwagi w porannym raporcie.
To nie jest predykcja — to sygnał.

### RawNewsItem
Surowa, nieprzetworzona wiadomość pobrana ze źródła. Przed klasyfikacją,
przed deduplikacją, przed scoringiem. Wejście pipeline'u.
Przechowywana w SQLite dla audytu (co system pobrał, co odrzucił).

### EventClassification
Strukturalny output LLM dla pojedynczej wiadomości: kto (aktor), co
(temat, akcja), jak silne (eventStrength), jak nowe (novelty), jak konkretne
(concreteness) i czy ma znaczenie rynkowe.

### AssetImpact
Pojedynczy instrument finansowy, na który RadarSignal może wpłynąć —
z oczekiwanym kierunkiem, pewnością i horyzontem czasowym.
To nie jest sygnał transakcyjny — to obserwacja potencjalnej reakcji.

### ImpactRule
Statyczna, lokalna reguła mapująca (aktor + temat + akcja) na zestaw
AssetImpact. Silnik reguł, a nie LLM, wybiera aktywa.

### ReactionCheck
Opcjonalny krok weryfikacji, czy rynek już wycenił zdarzenie.
W MVP zawsze `not_checked`.

### UnmappedSignal
RadarSignal, dla którego kombinacja (aktor + temat + akcja) nie pasowała
do żadnej ImpactRule. Sygnał nadal trafia do arkusza, ale z pustą listą
aktywów i flagą `unmapped`, aby operator mógł zdecydować o dodaniu reguły.
Nigdy nie jest cicho pomijany.

### Mapowanie trójpoziomowe
Strategia dopasowania reguł:
1. Próba dokładna: actor + theme + action
2. Fallback szerszy: actor + theme (bez akcji)
3. Ostateczność: oznacz jako UnmappedSignal
Żaden news nie przepada — system jasno informuje o poziomie pewności.

### Deduplikacja
Deduplikacja między źródłami jest obowiązkowa. Ta sama historia w GDELT
i Google News RSS to jeden story. Deduplikacja przez znormalizowany headline
(usunięcie stopwords, lowercase, porównanie podobieństwa).
Zatrzymywany jest wyższej jakości source (whitelist priority).

### Scoring fixed N with floor
Przed LLM newsy dostają score punktowy. Do LLM trafia max 30 newsów
ze score >= 3. W cichy dzień może być 0 — radar może milczeć.
W ruchliwy dzień koszt LLM jest kontrolowany (max 30).

### LLMClassifier (adapter)
Interfejs abstrakcyjny dla providera LLM. Strategia adaptera:
- Start: Gemini (natywne structured outputs, JSON schema)
- Fallback: DeepSeek (jeśli Gemini nie odpowiada)
- Przyszłość: OpenAI

### SQLite (audit trail)
SQLite przechowuje:
- **raw_news** — wszystkie pobrane newsy z statusem przetwarzania
- **radar_signals** — pełny output pipeline'u (klasyfikacja, mapowanie, wynik)
Google Sheets jest raportem. SQLite jest źródłem historii i audytu.

### Error handling
Pipeline kontynuuje działanie mimo błędów poszczególnych kroków.
Każdy błąd jest logowany. Jeśli błąd jest krytyczny dla raportu,
adnotacja o błędzie ląduje w MorningBrief.

### MorningBrief ranking
Ranking sygnałów do porannego briefu (max 10):
1. Filtruj: isMarketRelevant = true
2. Sortuj: eventStrength malejąco
3. Tie-break: novelty wyższe = wyżej
4. Jeśli < 10: uzupełnij isMarketRelevant = false z najwyższym strength

---

## Domain-specific: Job Scraper (nowy pipeline)

### FetcherConfig
Kontrakt między pipeline'em a fetcherem. Pipeline przekazuje:
- `query` — główne zapytanie (np. "Angular")
- `filters` — dodatkowe filtry per portal (np. `{ experienceLevel: "senior" }`)
- `maxItems` — limit ofert do pobrania

### HttpFetcherEngine
Generyczny silnik HTTP do scrapowania portali z wewnętrznym REST API.
Zarządza: paginacją (offset/page/cursor), rate limitingiem (delay + jitter),
retry z backoffem, User-Agent rotation. Nie ma dostępu do bazy danych —
tylko zwraca surowe dane.

### ResponseMapper
Osobna klasa per portal, która parsuje JSON z API portalu i mapuje
na `RawNewsItem[]`. Odpowiada za: ekstrakcję tablicy items z JSON-a,
mapowanie pól (title, company, salary, skills, URL), ekstrakcję paginacji.

### Portal API (wewnętrzne)
Niepubliczne REST API używane przez SPA portalu. Przykłady:
- JustJoin.it: `GET /api/candidate-api/offers?skills=...`
- NoFluffJobs: `POST /api/search/posting`
- Pracuj.pl: `GET /massachusetts.pracuj.pl/recommendedJobOffers/listing/grouped`

### PartialFailureError
Błąd zbierający listę błędów z poszczególnych fetcherów. Nie przerywa
pipeline'u — każdy fetcher działa niezależnie. Na końcu pipeline'u
loguje podsumowanie: które źródła działały, które nie.

### Deduplikacja międzyportelowa
Deduplikacja ofert pracy po tytule + firmie, wykonywana po zebraniu
wyników ze wszystkich fetcherów (a nie wewnątrz fetchera).
Istniejący `DeduplicateStep` w pipeline'ie.

### Scraper placement (decyzja)
Silnik scrapujący (HttpFetcherEngine + mappers) żyje wewnątrz
`morning-radar` w katalogu `src/fetchers/`. W przyszłości może być
wydzielony do osobnego pakietu, gdy liczba portali przekroczy 5+.