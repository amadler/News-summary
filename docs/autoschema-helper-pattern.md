# AutoSchema — wzorzec helpera

## Koncept

Helper to jedna funkcja, która bierze Zod schema i zwraca gotowe `storage`, `output` i `systemPrompt`. Schema woła ją w 2 liniach zamiast pisać 180 linii boilerplate'u.

```
┌─────────────────────────────────────────────┐
│  schemas/gpu-prices.ts                      │
│                                             │
│  import { autoSchema } from ".../helper"    │
│  const auto = autoSchema("gpu_prices", Zod) │
│                                             │
│  const schema = {                           │
│    name: "gpu-prices",                      │
│    fetchers: [...],                         │
│    llm: { outputSchema: Zod },              │
│    storage: auto.storage,     ← 2 linie     │
│    output: auto.output,       ← 2 linie     │
│  }                                          │
└─────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────┐
│  Pipeline (bez zmian)                       │
│                                             │
│  schema.storage.createTableSQL   ← działa   │
│  schema.storage.insertSQL        ← działa   │
│  schema.storage.mapToRow         ← działa   │
│  schema.output.sheetsColumns     ← działa   │
│  schema.output.mapToRow          ← działa   │
└─────────────────────────────────────────────┘
```

## Helper: `autoSchema()`

```typescript
// src/core/auto-schema.ts

import { z } from "zod";

interface AutoStorage {
  createTableSQL: string;
  insertSQL: string;
  mapToRow: (item: Record<string, unknown>) => Record<string, unknown>;
  createIndexesSQL?: string;
}

interface AutoOutput {
  sheetsColumns: string[];
  mapToRow: (item: Record<string, unknown>) => (string | number | boolean)[];
  sheetTabName?: string;
}

interface AutoResult {
  storage: AutoStorage;
  output: AutoOutput;
  systemPrompt: string;
}

export function autoSchema(
  tableName: string,
  zodSchema: z.ZodObject<any>,
): AutoResult {
  const shape = zodSchema.shape;
  const fields = Object.entries(shape) as [string, z.ZodTypeAny][];

  // --- tu logika z prototypu ---
  // zwraca { storage: {...}, output: {...}, systemPrompt: "..." }
}
```

## Użycie w schemacie

```typescript
// schemas/gpu-prices.ts

import { z } from "zod";
import type { SchemaDefinition } from "../src/core/schema.types.js";
import { autoSchema } from "../src/core/auto-schema.js";

const OutputSchema = z.object({
  model: z.string().min(1).describe("GPU model name"),
  price: z.number().describe("Price in USD"),
  retailer: z.string().min(1).describe("Store name"),
  inStock: z.boolean().describe("Is in stock"),
});

const auto = autoSchema("gpu_prices", OutputSchema);

const schema: SchemaDefinition = {
  name: "gpu-prices",
  description: "GPU prices from various retailers",

  fetchers: [new GoogleNewsRssFetcher()],

  // LLM — prompt auto-generowany, ale możesz nadpisać
  llm: {
    outputSchema: OutputSchema,
    // systemPrompt: auto.systemPrompt,  ← domyślnie
    // buildUserPrompt: ...              ← opcjonalnie
  },

  // storage i output — auto
  storage: auto.storage,
  output: auto.output,
};

export default schema;
```

## A jeśli chcę coś zmienić?

```typescript
// Nadpisujesz TYLKO to, co chcesz zmienić
const schema: SchemaDefinition = {
  // ...
  storage: {
    ...auto.storage,
    createIndexesSQL: `CREATE INDEX ...`,  // tylko to zmieniasz
  },
  output: {
    ...auto.output,
    sheetTabName: "GPU Prices",            // tylko to zmieniasz
  },
};
```

## Podsumowanie

| Aspekt | Wartość |
|---|---|
| Helper to | Jedna funkcja, jeden plik (`src/core/auto-schema.ts`) |
| Schema woła | `const auto = autoSchema(...)` i rozkłada w 2 miejscach |
| Pipeline | Nie zmienia się — czyta `schema.storage` i `schema.output` jak zawsze |
| Nadpisywanie | Spread operator + zmiana konkretnego pola |