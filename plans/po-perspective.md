# Morning Radar — Perspektywa Product Ownera

> **Cel tego dokumentu:** Oddzielić faktyczną logikę biznesową od kodu, który mógł być wygenerowany/halucynowany przez AI. Przedstawić system tak, jak widzi go PO — bez technicznego szumu.

---

## 🧭 Po co to powstało?

Morning Radar to **poranny skan newsów + analiza wpływu na rynki finansowe**. Zamiast czytać 50 artykułów, dostajesz 1 arkusz Google Sheets z 10 najważniejszymi sygnałami i mapowaniem na instrumenty finansowe.

---

## 📊 Co system RZECZYWIŚCIE ROBI (działające funkcje)

### 1. Zbieranie newsów
| Źródło | Status |
|--------|--------|
| **Google News RSS** | ✅ Działa — szuka po frazach: "Trump tariff China", "Elon Musk Tesla", "Middle East oil" itp. |
| **GDELT API** | ❌ Wyłączony — timeouty 20s, zakomentowany w kodzie |

### 2. Filtrowanie i scoring
- Odrzuca duplikaty (po URL + podobieństwie tytułu)
- Punktuje newsy: +3 za aktora w tytule, +2 za temat, +2 za wiarygodne źródło, +1 za świeżość, -2 za opinie, -3 za clickbait
- Do LLM trafia max 30 najlepszych newsów (ze score >= 3)

### 3. Klasyfikacja przez AI
- **Primary:** Gemini (Google) — natywne structured outputs
- **Fallback:** DeepSeek / Ollama (lokalny) — jeśli Gemini nie odpowie
- LLM dostaje newsa i zwraca JSON: kto (aktor), o czym (temat), co się stało (akcja), jak ważne (1-5), czy wpływa na rynek (tak/nie)

### 4. Mapowanie na instrumenty finansowe
6 reguł biznesowych, np.:
- Trump → cła na Chiny → eskalacja → SPY w dół, VIX w górę, GOLD mieszane
- Musk → Dogecoin → potwierdzenie → DOGE w górę
- Trump → Fed/USD → groźba → DXY w górę, złoto mieszane

Jeśli news nie pasuje do żadnej reguły → ląduje jako "unmapped" (nie jest cicho pomijany).

### 5. Zapis do SQLite
- `raw_news` — wszystkie pobrane newsy (audyt: co system widział)
- `radar_signals` — wyniki pipeline'u (klasyfikacja + mapowanie)
- `pipeline_log` — logi każdego uruchomienia
- `usage_log` — ślad API (tokeny, koszty, błędy)

### 6. Google Sheets (3 zakładki)
| Zakładka | Zawartość |
|----------|-----------|
| **Events** | Wszystkie sklasyfikowane newsy z oceną |
| **AssetMap** | Mapowanie na instrumenty finansowe |
| **MorningBrief** | Top 10 najważniejszych sygnałów (max 10 wierszy) |

### 7. Harmonogram
- Domyślnie: **codziennie 7:00, pon-pt** (node-cron)
- Można uruchomić ręcznie: `npm run morning`

---

## 🧪 Co ma testy (czyli wiemy że działa)

| Moduł | Testy |
|-------|-------|
| Filtrowanie słów kluczowych | ✅ |
| Scoring + rankAndCap | ✅ |
| Deduplikacja | ✅ |
| Modele danych (walidacja Zod) | ✅ |
| Reguły mapowania (spójność) | ✅ |

---

## 🧟 Co jest MARTWE (agent to wygenerował, nikt nie używa)

### 🔴 Do wywalenia (nikt nie woła)

| Element | Linii kodu | Dlaczego martwe |
|---------|-----------|-----------------|
| `src/core/steps/save-signals.step.ts` | 21 | Stary krok zapisu — zastąpiony przez generyczny `SaveResultsStep` |
| `src/core/steps/sheets-output.step.ts` | 81 | Wykomentowany w pipeline — nikt go nie woła |
| `plans/` — 8 plików | ~800 | Plany sprzed refaktoryzacji, wszystko już zaimplementowane |

### 🟡 Podejrzane (agent wygenerował, nie wiadomo czy działa)

| Element | Linii kodu | Problem |
|---------|-----------|---------|
| **Schema-Agnostic Pipeline Framework** (`src/core/`) | ~800 | Agent wygenerował framework "na zapas" do wielu topiców badawczych. Pipeline nie zapisuje do Google Sheets (krok wykomentowany). Framework istnieje, ale jedyny działający schemat to `morning-radar`. |
| **HttpFetcherEngine** (`src/fetchers/http-fetcher-engine.ts`) | 348 | Generyczny silnik HTTP z paginacją, rate limitingiem, retry, User-Agent rotation. NIGDY nie testowany end-to-end. |
| **Job portal fetchery** (JustJoin, NoFluff, Pracuj) | ~200 | Używają HttpFetcherEngine. Schema `angular-jobs` istnieje, ale nikt nie potwierdził że pipeline z nią działa. |
| **Usage Tracking** (`src/usage/`) | ~300 | 3 klasy do logowania. `RateLimitGuard` ostrzega o limitach RPM/TPM — wygląda na agenta który przesadził. |
| **Ollama local LLM** | ~50 | Przejście z płatnych API na lokalny model. Działa przez OpenAI-compatible endpoint, ale `DEEPSEEK_API_KEY=ollama` to placeholder. |
| **`angular-jobs` schema** | 290 | Schema do scrapowania ofert pracy Angular. Istnieje, ale nikt nie uruchomił pipeline'u z tą schemą. |

### 🟢 Agent-nadmiarowe (działa, ale przesadzone)

| Element | Problem |
|---------|---------|
| **`CONTEXT.md`** — "Język Domeny" | Agent próbował narzucić DDD (Domain-Driven Design) z "ubiquitous language". Niektóre terminy są użyteczne (RadarSignal, RawNewsItem), ale większość to agent-wymysły (SchemaDefinition, Schema Agent). |
| **`plans/architecture-readability-refactor-plan.md`** | 8-fazowy plan refaktoryzacji. Brzmi jak lista życzeń agenta: "Strategy Pattern dla LLM", "Result<T,E>", "BaseMapper utilities". |
| **`AGENTS.md`** — workflow rules | Agent opisał jak agent ma pracować. "Każdy ficzer w nowym oknie kontekstu", "Każdy epic na nowej gałęzi". Meta. |

---

## 📋 Historyjki użytkownika (PO视角)

### Historyjka 1: Poranny przegląd newsów
> **Jako** inwestor  
> **Chcę** codziennie rano dostać zestawienie najważniejszych newsów finansowych  
> **Żebym** mógł szybko ocenić sytuację rynkową bez czytania 50 artykułów

**Akceptacja:**
- System pobiera newsy z Google News RSS o 7:00 rano
- Filtruje pod kątem kluczowych aktorów (Trump, Musk) i tematów (cła, Chiny, Fed, ropa, crypto)
- Klasyfikuje przez AI (kto, o czym, jak ważne)
- Zapisuje do Google Sheets w 3 zakładkach
- MorningBrief pokazuje max 10 najważniejszych sygnałów

### Historyjka 2: Mapowanie na instrumenty finansowe
> **Jako** inwestor  
> **Chcę** wiedzieć które instrumenty finansowe mogą zareagować na dany news  
> **Żebym** mógł podjąć świadomą decyzję inwestycyjną

**Akceptacja:**
- System mapuje newsy na instrumenty (SPY, QQQ, GOLD, DXY, BTC, DOGE itp.)
- Określa kierunek (w górę/w dół/mieszane), pewność (1-5), horyzont czasowy
- Jeśli news nie pasuje do żadnej reguły → oznaczony jako "unmapped" (nie pomijany)

### Historyjka 3: Audyt i historia
> **Jako** operator systemu  
> **Chcę** wiedzieć co system pobrał, co odrzucił i dlaczego  
> **Żebym** mógł debugować i ufać wynikom

**Akceptacja:**
- Wszystkie pobrane newsy lądują w SQLite (nawet odrzucone)
- Każde uruchomienie pipeline'u jest logowane
- Użycie API (tokeny, koszty, błędy) jest śledzone

### Historyjka 4: Dodanie nowego źródła danych
> **Jako** operator systemu  
> **Chcę** dodać nowe źródło newsów (np. NewsAPI, RSS konkretnego portalu)  
> **Żebym** miał szerszy zakres informacji

**Akceptacja:**
- Wystarczy dodać nowy plik fetchera implementujący interfejs Fetcher
- System automatycznie używa nowego źródła w pipeline
- Jedno źródło może paść (timeout/błąd) → reszta działa

### Historyjka 5: Nowy temat badawczy (niezrealizowana)
> **Jako** operator systemu  
> **Chcę** uruchomić pipeline dla innego tematu niż finanse (np. oferty pracy, ceny GPU)  
> **Żebym** mógł używać tego samego silnika do różnych celów

**Akceptacja:**
- Definiuję nowy plik schematu (źródła, prompt LLM, storage, output)
- Uruchamiam przez `npm run morning <nazwa-schematu>`
- **STATUS: Framework istnieje, ale nie był testowany. SheetsOutput wyłączony.**

---

## 📊 Rekomendacja

### Co zrobić natychmiast (sprzątanie)
1. **Wywalić** `save-signals.step.ts` — nikt nie używa
2. **Odkomentować** SheetsOutput w pipeline LUB wywalić cały plik
3. **Wyczyścić** `plans/` — zostawić tylko aktualne plany
4. **Zamknąć** zakładkę `src/jobs/pipeline.types.ts` — plik nie istnieje

### Co zweryfikować (czy agent nie nałgał)
1. **Czy schema pipeline faktycznie działa?** Uruchomić `npm run morning morning-radar` i zobaczyć czy zapisuje do SQLite
2. **Czy HttpFetcherEngine faktycznie scrapuje?** Uruchomić `scripts/test-fetchers.ts` i sprawdzić czy JustJoin/NoFluff/Pracuj zwracają dane
3. **Czy Ollama lokalny LLM działa?** Sprawdzić czy `DEEPSEEK_BASE_URL=http://localhost:11434/v1` faktycznie odpowiada

### Co podjąć (decyzja)
1. **Czy kontynuować refactor?** Branch `refactor` ma 1 WIP commit. Albo kontynuować, albo porzucić.
2. **Czy rozwijać schema-agnostic?** Framework istnieje, ale czy faktycznie potrzebujesz wielu topiców badawczych?
3. **Czy naprawić GDELT?** Źródło wyłączone przez timeouty. Można spróbować z większym timeoutem lub innym endpointem.
