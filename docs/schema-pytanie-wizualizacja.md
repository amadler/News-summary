# Wizualizacja: co jest wspólne, co unikalne w schemacie

## Pytanie: "Skoro jest jeden typ, to DB i Sheets powinny być wspólne?"

### Obecnie — każdy schema definiuje wszystko od zera

```
┌─────────────────────────────────────────────────────────────┐
│  schemas/angular-jobs.ts (290 linii)                       │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  🔵 UNIKALNE (domena + logika biznesowa)            │   │
│  │                                                     │   │
│  │  • nazwa, opis                                      │   │
│  │  • fetchery (JustJoin, NoFluff, Pracuj)             │   │
│  │  • keywords + scorer (reguły punktowania)            │   │
│  │  • transform (dodaje UUID)                          │   │
│  │  • buildUserPrompt (instrukcja dla LLM)              │   │
│  │  • Zod schema (struktura danych)                    │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  🔴 POWTARZALNE (boilerplate do wygenerowania)      │   │
│  │                                                     │   │
│  │  • systemPrompt  ──┐                                │   │
│  │  • CREATE TABLE   ─┤  wszystko wynika               │   │
│  │  • INSERT         ─┤  z Zod schema                  │   │
│  │  • mapToRow (DB)  ─┤                                │   │
│  │  • sheetsColumns  ─┘                                │   │
│  │  • mapToRow (Sheets)                                │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### Helper: jedna funkcja generuje wszystko z Zod

```
                    ┌──────────────────────┐
                    │  Zod schema          │
                    │  z.object({          │
                    │    title, company,   │
                    │    salary, remote    │
                    │  })                  │
                    └──────────┬───────────┘
                               │
                    ┌──────────▼───────────┐
                    │  autoSchema()        │
                    │  (60 linii kodu)     │
                    └──────────┬───────────┘
                               │
          ┌────────────────────┼────────────────────┐
          ▼                    ▼                    ▼
┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐
│  storage          │ │  output          │ │  systemPrompt    │
│                   │ │                  │ │                  │
│  CREATE TABLE     │ │  sheetsColumns   │ │  "Extract JSON:  │
│  INSERT           │ │  mapToRow        │ │   - title: str   │
│  mapToRow         │ │                  │ │   - salary: num" │
└──────────────────┘ └──────────────────┘ └──────────────────┘
```

### Po refaktorze — schema mówi TYLKO o domenie

```
┌─────────────────────────────────────────────────────────────┐
│  schemas/angular-jobs.ts (~110 linii)                      │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  🔵 ZOSTAJE (to co ważne)                           │   │
│  │                                                     │   │
│  │  const auto = autoSchema("angular_jobs", ZodSchema) │   │
│  │                                                     │   │
│  │  • nazwa, opis                                      │   │
│  │  • fetchery (JustJoin, NoFluff, Pracuj)             │   │
│  │  • keywords + scorer (reguły punktowania)            │   │
│  │  • transform (dodaje UUID)                          │   │
│  │  • buildUserPrompt (opcjonalnie)                    │   │
│  │  • Zod schema (struktura danych)                    │   │
│  │                                                     │   │
│  │  storage: auto.storage,       ← 1 linia             │   │
│  │  output: auto.output,         ← 1 linia             │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## Czego helper NIE generuje (bo to logika, nie mapping)

```
┌─────────────────────────────────────────────────────┐
│  ZOSTAJE RĘCZNIE (bo to decyzje, nie powtórzenia)   │
├─────────────────────────────────────────────────────┤
│                                                      │
│  scorer: (item) => {                                 │
│    // reguły: premia za hybrydę, kara za bank       │
│    // to logika BIZNESOWA, nie mapowanie danych      │
│  }                                                   │
│                                                      │
│  transform: (data, original) => {                    │
│    // łączy LLM output z impact-rules                │
│    // to logika DZIEDZINOWA, nie mapowanie           │
│  }                                                   │
│                                                      │
└─────────────────────────────────────────────────────┘
```

## Podsumowanie w jednym zdaniu

**Storage + Output + Prompt** = mechaniczne mapowanie pól → **helper**
**Scorer + Transform + Fetchery** = logika biznesowa → **ręcznie**