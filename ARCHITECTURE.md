# Architecture & SOLID Rules (Morning Radar)

Ten dokument definiuje obowiązkowe reguły architektoniczne oraz standardy czystego kodu egzekwowane automatycznie przez Husky, ESLint, `dependency-cruiser` i `knip`. Każdy agent AI oraz programista MUSI przestrzegać tych zasad przed wygenerowaniem kodu.

---

## 1. Architektura Warstwowa (Dependency Inversion Principle)

Projekt opiera się na architekturze warstwowej z jednokierunkowym przepływem zależności (do wewnątrz, ku domenie):

1. **Warstwa Domenowa (`src/data/`, `src/mapping/`, `src/filters/`)**
   - Zawiera czyste modele danych (`zod`), reguły biznesowe (`impact-rules`), filtrowanie, scoring i mapowanie zdarzeń na aktywa.
   - **ZAKAZ:** Nie może importować NICZEGO z warstw infrastruktury (`fetchers`, `llm`, `sheets`, `storage`), konfiguracji (`config`) ani orkiestratora (`jobs`).
   - Wszystkie funkcje tutaj muszą być deterministyczne (Pure Functions) i łatwe do przetestowania bez mockowania I/O.

2. **Warstwa Konfiguracji (`src/config/`)**
   - Waliduje zmienne środowiskowe (`env.ts`) oraz statyczne zapytania (`queries.ts`).
   - Może importować wyłącznie zewnętrzne biblioteki (np. `zod`) oraz typy z `src/data/`.

3. **Warstwa Adapterów / Infrastruktury (`src/fetchers/`, `src/llm/`, `src/sheets/`, `src/storage/`)**
   - Realizuje operacje I/O (sieć, LLM, SQLite, Google Sheets) w oparciu o interfejsy (np. `Fetcher`, `LLMClassifier`).
   - **ZAKAZ:** Adaptery NIE MOGĄ importować siebie nawzajem (np. `llm` nie może importować `storage`, `fetchers` nie mogą importować `sheets`).
   - Mogą importować wyłącznie z `src/data/` oraz `src/config/`.

4. **Warstwa Orkiestracji (`src/jobs/`, `src/index.ts`)**
   - Jedyne miejsce w aplikacji, które zna wszystkie warstwy, wstrzykuje zależności (Dependency Injection) i spina 8-krokowy pipeline w całość.

---

## 2. Reguły Czystego Kodu i SOLID (Egzekwowane przez ESLint)

Aby uniknąć pętli błędów podczas `pre-commit`, generowany kod musi spełniać następujące limity:

- **Single Responsibility (`max-lines-per-function: 50`):**
  - Żadna funkcja ani metoda nie może przekraczać **50 linii kodu** (nie licząc pustych linii i komentarzy).
  - Jeśli krok pipeline'u w `morning-radar.job.ts` jest dłuższy, rozbij go na małe, prywatne funkcje pomocnicze lub osobne klasy kroków (np. `Step1FetchNews`, `Step5ClassifyNews`).
- **Niska złożoność cyklomatyczna (`complexity: 8`):**
  - Maksymalnie 8 ścieżek decyzyjnych (`if`, `else`, `switch`, `&&`, `||`, `?:`) w jednej funkcji.
  - Zamiast zagnieżdżonych `if/else` używaj wczesnych zwrotów (*early return*), tablic mapujących lub obiektów strategii.
- **Segregacja interfejsów i czyste sygnatury (`max-params: 4`):**
  - Funkcja lub konstruktor może przyjmować maksymalnie **4 parametry**.
  - Jeśli potrzebujesz przekazać więcej zależności (np. do kroku pipeline'u), zgrupuj je w obiekt `deps: { db, logger, classifier }` (Parameter Object).
- **Ścisłe typowanie (`no-explicit-any: error`, `consistent-type-imports: error`):**
  - Zakaz używania `any` (używaj `unknown` + walidacji `zod`).
  - Importy służące wyłącznie jako typy muszą używać składni `import type { ... }`.

---

## 3. Higiena Repozytorium (`knip` & Git)

- **Zero martwego kodu (`knip`):** Nie zostawiaj nieużywanych eksportów, plików, zmiennych ani zależności w `package.json`. Jeśli refaktoryzujesz plik, usuń stary kod w tym samym commicie.
- **Nazwy branchy (`validate-branch-name`):** Nigdy nie pracuj bezpośrednio na `master`/`main`. Używaj wyłącznie nazw pasujących do wzorca: `^(feat|feature|fix|refactor|chore|docs)\/[a-z0-9-]+$`.
