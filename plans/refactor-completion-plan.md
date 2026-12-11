# Plan dokończenia refactora

> **Cel:** Dokończyć to co zaczął WIP commit na branchu `refactor` — usunięcie duplikacji między starą ścieżką `src/jobs/` a nową `src/core/`, i uruchomienie pipeline'u w nowej architekturze.

---

## ✅ Co już zrobione (WIP commit)
- Usunięto `src/jobs/` (stary pipeline)
- Usunięto zduplikowany `FetchNewsStep`

## ❌ Co zostało do zrobienia

### Krok 1: Odkomentować SheetsOutput w build-steps.ts
**Plik:** `src/core/build-steps.ts:55`
**Co:** Odkomentować `steps.push(new SchemaSheetsOutputStep(schema))`
**Dlaczego:** Bez tego pipeline nie zapisuje do Google Sheets — to najważniejsza funkcja biznesowa

### Krok 2: Usunąć martwy plik save-signals.step.ts
**Plik:** `src/core/steps/save-signals.step.ts`
**Co:** Usunąć — to stary krok specyficzny dla finansów, zastąpiony przez generyczny `SaveResultsStep`
**Ryzyko:** Nikt go nie importuje, bezpieczne do usunięcia

### Krok 3: Zweryfikować że pipeline się kompiluje
**Co:** `npm run typecheck` — sprawdzić czy nie ma błędów TypeScript po zmianach

### Krok 4: Uruchomić testy
**Co:** `npm test` — sprawdzić czy istniejące testy przechodzą

### Krok 5: Zaktualizować BACKLOG i CHANGELOG
**Co:** Oznaczyć refactor jako done, dodać wpis do changeloga

### Krok 6: PR do mastera
**Co:** Commit + push + PR, potem merge

---

## 🔍 Co NIE wchodzi w zakres (na teraz)
- **Nie ruszamy** HttpFetcherEngine (348 linii) — to osobna sprawa
- **Nie ruszamy** angular-jobs schemy — nie testowana, nie wiemy czy działa
- **Nie ruszamy** Usage Trackingu — działa, nie ma potrzeby zmieniać
- **Nie ruszamy** LLM adapterów — działają, refactor to overengineering
- **Nie dodajemy** nowych bibliotek (axios, neverthrow, p-retry) — to był pomysł agenta
