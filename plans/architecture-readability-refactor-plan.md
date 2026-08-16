# Plan: Porządkowanie architektury i czytelności kodu

## Cel
Uprościć kod przez:
- unifikację pipeline,
- standaryzację integracji HTTP i LLM,
- usunięcie duplikacji,
- ograniczenie ifologii i zagnieżdżonych try/catch.

Największy zwrot da najpierw konsolidacja dwóch równoległych ścieżek pipeline (legacy jobs + schema core), potem wspólny klient HTTP i wspólny executor retry/fallback, a na końcu porządki domenowe i testowe.

## Fazy i kroki

### Faza 1: Architektura docelowa i granice modułów
1. Potwierdzić, że jedyną ścieżką runtime będzie schema pipeline ([src/core](src/core) + [schemas](schemas)), a legacy path w [src/jobs](src/jobs) zostaje zamrożony i wycofany.
2. Zdefiniować moduły odpowiedzialności: Pipeline Orchestration, Data Fetch, Mapping/Normalization, LLM Extraction, Persistence, Reporting.
3. Spisać kontrakty wejścia/wyjścia między modułami na poziomie typów Result zamiast wyjątków sterujących przepływem.

### Faza 2: Konsolidacja pipeline
1. Zastąpić duplikaty kroków z [src/jobs/steps](src/jobs/steps) pojedynczym zestawem kroków w [src/core/steps](src/core/steps).
2. Ujednolicić build steps przez jedną fabrykę kroków w [src/core/build-steps.ts](src/core/build-steps.ts).
3. Naprawić użycie schema keywords w [src/core/steps/keyword-filter.step.ts](src/core/steps/keyword-filter.step.ts), aby nie korzystać z hardcoded filters.

### Faza 3: Unifikacja HTTP i retry policy
1. Wprowadzić jeden HttpClient wrapper oparty o `undici` lub `axios` z pluginami retry i rate limit.
2. Zastąpić ręczne retry/backoff i częściową obsługę 429 biblioteką `p-retry` lub `async-retry` oraz limiterem `bottleneck`.
3. Dodać jeden Error Adapter mapujący HTTP, timeout i parse errors do spójnego modelu błędów (Retryable, Permanent, RateLimited, Auth).

### Faza 4: Uproszczenie LLM adapterów
1. Wdrożyć Strategy Pattern dla providerów LLM: GeminiProvider, DeepSeekProvider i opcjonalnie provider OpenAI-compatible.
2. Wydzielić wspólne retry/fallback do jednego executor policy (bez powielania między [src/llm/gemini.classifier.ts](src/llm/gemini.classifier.ts), [src/llm/deepseek.classifier.ts](src/llm/deepseek.classifier.ts) i [src/core/llm-executor.ts](src/core/llm-executor.ts)).
3. Wprowadzić wynik `Result<T, E>` z centralną klasyfikacją błędów i decyzją o fallback.
4. Przenieść usage tracking do warstwy middleware/interceptor, by ograniczyć rozsiane `record usage`.

### Faza 5: Deduplikacja mapperów i normalizacja danych
1. Utworzyć BaseMapper utilities (salary formatting, date normalization, id generation, skill extraction).
2. Dodać opcjonalny wynik mapowania z ostrzeżeniami i błędami mapowania zamiast cichego pomijania rekordów.
3. Rozdzielić extract items i normalize item, by łatwo testować i wykrywać zmiany API dostawców.

### Faza 6: Ograniczenie ifologii i try/catch
1. Zamienić zagnieżdżone if/try-catch na guard clauses i polityki decyzyjne.
2. Wydzielić warunki biznesowe do osobnych pure functions (policy objects), szczególnie scoring/filtering/mapping.
3. Ograniczyć try-catch do granic I/O: HTTP, DB, Sheets, LLM.

### Faza 7: Czytelność i testowalność
1. Dodać testy kontraktowe dla providerów LLM i mapperów fetcherów.
2. Dodać snapshot/fixture tests dla payloadów API i parserów.
3. Dodać lint rules ograniczające complexity i duplicated branches.

### Faza 8: Migracja i rollout
1. Wykonać rollout etapami z feature flags i metrykami błędów, kosztu tokenów i liczby wyników.
2. Usunąć martwy kod legacy po stabilizacji i aktualizacji ADR + CHANGELOG + BACKLOG.

## Kluczowe pliki
- [src/core/build-steps.ts](src/core/build-steps.ts)
- [src/core/pipeline-runner.ts](src/core/pipeline-runner.ts)
- [src/core/llm-executor.ts](src/core/llm-executor.ts)
- [src/llm/gemini.classifier.ts](src/llm/gemini.classifier.ts)
- [src/llm/deepseek.classifier.ts](src/llm/deepseek.classifier.ts)
- [src/llm/schemas.ts](src/llm/schemas.ts)
- [src/fetchers/http-fetcher-engine.ts](src/fetchers/http-fetcher-engine.ts)
- [src/fetchers/mappers/response-mapper.types.ts](src/fetchers/mappers/response-mapper.types.ts)
- [src/fetchers/mappers/justjoin-api.mapper.ts](src/fetchers/mappers/justjoin-api.mapper.ts)
- [src/fetchers/mappers/nofluff-api.mapper.ts](src/fetchers/mappers/nofluff-api.mapper.ts)
- [src/fetchers/mappers/pracuj-pl.mapper.ts](src/fetchers/mappers/pracuj-pl.mapper.ts)
- [src/filters/keyword-filter.ts](src/filters/keyword-filter.ts)
- [src/filters/scoring.ts](src/filters/scoring.ts)
- [src/bootstrap.ts](src/bootstrap.ts)
- [src/index.ts](src/index.ts)

## Weryfikacja
1. Metryki bazowe i po zmianach: liczba try/catch, liczba if, liczba zduplikowanych kroków pipeline, liczba miejsc z retry loop.
2. Testy jednostkowe mapperów i providerów LLM na fixture payloadach.
3. Testy integracyjne pipeline end-to-end dla morning-radar i angular-jobs.
4. Testy odporności: symulacja 429, timeout, 5xx, malformed JSON, invalid API key.
5. Kontrola kosztów: porównanie usage tracking przed i po.
6. Kontrola jakości kodu: complexity thresholds i duplicate code checks w CI.

## Decyzje
- In scope: czytelność, deduplikacja, stabilność błędów, porządek modułów.
- Out of scope: zmiany produktu/funkcji biznesowych i redesign danych poza potrzebami porządkowymi.
- Priorytet: najpierw konsolidacja pipeline, potem HTTP/LLM, potem cleanup domenowy.
- Preferowane biblioteki: `undici` lub `axios + axios-retry`, `p-retry`, `bottleneck`, `pino`, `neverthrow` (lub własny Result), `ts-pattern`, `zod`.

## Further considerations
1. Klient HTTP: `undici` (wydajność) vs `axios` (ekosystem/interceptory). Rekomendacja: `axios` dla szybszego porządkowania.
2. Model błędów: `neverthrow` vs własny Result type. Rekomendacja: `neverthrow` dla szybszego wdrożenia.
3. Wycofanie legacy jobs: soft deprecate z telemetry przez 1-2 sprinty, potem usunięcie.
