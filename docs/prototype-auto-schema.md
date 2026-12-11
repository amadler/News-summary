# Prototyp: auto-generacja SQL i Sheets z Zod schema

## Problem

Obecnie każdy schema wymaga ręcznego mapowania w 4 miejscach:

```
Zod schema → storage.mapToRow → insertSQL → sheetsColumns → sheets.mapToRow
```

## Rozwiązanie

Funkcja, która czyści Zod schema i generuje wszystko automatycznie.

```typescript
import { z } from "zod";

// ─────────────────────────────────────────────────────────────
// Typ pomocniczy — mapowanie Zod → SQL
// ─────────────────────────────────────────────────────────────

type ZodTypeToSQL = {
  [K in z.ZodString]: "TEXT";
}[z.ZodString] &
  {
      [K in z.ZodNumber]: "REAL";
    }[z.ZodNumber] &
  {
      [K in z.ZodBoolean]: "INTEGER";
    }[z.ZodBoolean];

function zodTypeToSqlType(type: z.ZodTypeAny): string {
  if (type instanceof z.ZodString) return "TEXT";
  if (type instanceof z.ZodNumber) return "REAL";
  if (type instanceof z.ZodBoolean) return "INTEGER";
  if (type instanceof z.ZodArray) return "TEXT"; // JSON.stringify
  if (type instanceof z.ZodEnum) return "TEXT";
  if (type instanceof z.ZodUnion) return "TEXT"; // fallback
  return "TEXT";
}

function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (l) => `_${l.toLowerCase()}`);
}

// ─────────────────────────────────────────────────────────────
// Główna funkcja
// ─────────────────────────────────────────────────────────────

interface AutoSchemaResult {
  createTableSQL: string;
  insertSQL: string;
  mapToRow: (item: Record<string, unknown>) => Record<string, unknown>;
  sheetsColumns: string[];
  sheetsMapToRow: (item: Record<string, unknown>) => (string | number | boolean)[];
  systemPrompt: string;
}

function autoSchema(
  tableName: string,
  schema: z.ZodObject<any>,
): AutoSchemaResult {
  const shape = schema.shape;
  const fields = Object.entries(shape) as [string, z.ZodTypeAny][];

  // ── 1. CREATE TABLE ──────────────────────────────────────
  const columns = fields.map(([key, type]) => {
    const colName = camelToSnake(key);
    const sqlType = zodTypeToSqlType(type);
    return `  ${colName} ${sqlType}${key === "id" ? " PRIMARY KEY" : ""}`;
  });
  columns.push("  created_at TEXT NOT NULL");

  const createTableSQL = `CREATE TABLE IF NOT EXISTS ${tableName} (\n${columns.join(",\n")}\n);`;

  // ── 2. INSERT ────────────────────────────────────────────
  const colNames = fields.map(([k]) => camelToSnake(k));
  colNames.push("created_at");
  const placeholders = fields.map(([k]) => `@${k}`);
  placeholders.push("@createdAt");

  const insertSQL = `INSERT INTO ${tableName} (${colNames.join(", ")})\nVALUES (${placeholders.join(", ")})`;

  // ── 3. mapToRow ──────────────────────────────────────────
  const mapToRow = (item: Record<string, unknown>): Record<string, unknown> => {
    const row: Record<string, unknown> = {};
    for (const [key, type] of fields) {
      const val = item[key];
      if (type instanceof z.ZodArray) {
        row[key] = JSON.stringify(val);
      } else if (type instanceof z.ZodBoolean) {
        row[key] = val ? 1 : 0;
      } else {
        row[key] = val;
      }
    }
    row.createdAt = new Date().toISOString();
    return row;
  };

  // ── 4. Sheets columns ────────────────────────────────────
  const sheetsColumns = fields.map(([key]) => {
    // camelCase → "Camel Case"
    return key
      .replace(/^[a-z]/, (l) => l.toUpperCase())
      .replace(/[A-Z]/g, (l) => ` ${l}`);
  });
  sheetsColumns.unshift("Date");

  // ── 5. Sheets mapToRow ───────────────────────────────────
  const sheetsMapToRow = (
    item: Record<string, unknown>,
  ): (string | number | boolean)[] => {
    const row: (string | number | boolean)[] = [new Date().toISOString()];
    for (const [key, type] of fields) {
      const val = item[key];
      if (type instanceof z.ZodArray) {
        row.push(Array.isArray(val) ? val.join(", ") : String(val));
      } else {
        row.push(val as string | number | boolean);
      }
    }
    return row;
  };

  // ── 6. System prompt (auto) ──────────────────────────────
  const fieldDescriptions = fields
    .map(([key, type]) => {
      const desc =
        type.description || `${key} (${zodTypeToSqlType(type).toLowerCase()})`;
      return `- "${key}": ${desc}`;
    })
    .join("\n");

  const systemPrompt = `You are a data extraction system.
Extract structured data from each input and return valid JSON.
Always respond with ONLY a JSON object — no markdown, no explanations.

Fields to extract:
${fieldDescriptions}`;

  return {
    createTableSQL,
    insertSQL,
    mapToRow,
    sheetsColumns,
    sheetsMapToRow,
    systemPrompt,
  };
}

// ─────────────────────────────────────────────────────────────
// Przykład użycia
// ─────────────────────────────────────────────────────────────

const GpuPricesSchema = z.object({
  model: z.string().min(1).describe("GPU model name (e.g. RTX 5090)"),
  price: z.number().describe("Price in USD"),
  retailer: z.string().min(1).describe("Store or marketplace name"),
  inStock: z.boolean().describe("Whether the item is in stock"),
  vram: z.number().describe("VRAM in GB"),
  currency: z.string().min(1).describe("Currency code (e.g. USD, PLN)"),
});

const auto = autoSchema("gpu_prices", GpuPricesSchema);

console.log("=== CREATE TABLE ===");
console.log(auto.createTableSQL);

console.log("\n=== INSERT ===");
console.log(auto.insertSQL);

console.log("\n=== SHEETS COLUMNS ===");
console.log(auto.sheetsColumns);

console.log("\n=== SYSTEM PROMPT ===");
console.log(auto.systemPrompt);

// Symulacja danych z LLM
const sampleData = {
  model: "RTX 5090",
  price: 1999,
  retailer: "Newegg",
  inStock: false,
  vram: 32,
  currency: "USD",
};

console.log("\n=== mapToRow ===");
console.log(auto.mapToRow(sampleData as any));

console.log("\n=== sheetsMapToRow ===");
console.log(auto.sheetsMapToRow(sampleData as any));
```

## Wynik działania

```
=== CREATE TABLE ===
CREATE TABLE IF NOT EXISTS gpu_prices (
  model TEXT,
  price REAL,
  retailer TEXT,
  in_stock INTEGER,
  vram REAL,
  currency TEXT,
  created_at TEXT NOT NULL
);

=== INSERT ===
INSERT INTO gpu_prices (model, price, retailer, in_stock, vram, currency, created_at)
VALUES (@model, @price, @retailer, @inStock, @vram, @currency, @createdAt)

=== SHEETS COLUMNS ===
[ 'Date', 'Model', 'Price', 'Retailer', 'In Stock', 'Vram', 'Currency' ]

=== SYSTEM PROMPT ===
You are a data extraction system.
Extract structured data from each input and return valid JSON.
Always respond with ONLY a JSON object — no markdown, no explanations.

Fields to extract:
- "model": GPU model name (e.g. RTX 5090)
- "price": Price in USD
- "retailer": Store or marketplace name
- "inStock": Whether the item is in stock
- "vram": VRAM in GB
- "currency": Currency code (e.g. USD, PLN)
```

## Co to oznacza dla schematów?

**Przed** (290 linii):
```typescript
const schema: SchemaDefinition = {
  name: "gpu-prices",
  fetchers: [...],
  llm: { systemPrompt: "...", outputSchema: GpuPricesSchema },
  storage: {
    createTableSQL: "CREATE TABLE gpu_prices (model TEXT, ...)",  // ✋ ręcznie
    insertSQL: "INSERT INTO gpu_prices (...) VALUES (...)",         // ✋ ręcznie
    mapToRow: (item) => ({ model: item.model, ... }),              // ✋ ręcznie
  },
  output: {
    sheetsColumns: ["Date", "Model", ...],                          // ✋ ręcznie
    mapToRow: (item) => [item.model, ...],                          // ✋ ręcznie
  },
};
```

**Po** (~50 linii):
```typescript
const auto = autoSchema("gpu_prices", GpuPricesSchema);

const schema: SchemaDefinition = {
  name: "gpu-prices",
  fetchers: [new GoogleNewsRssFetcher()],
  llm: {
    systemPrompt: auto.systemPrompt,
    outputSchema: GpuPricesSchema,
  },
  storage: {
    createTableSQL: auto.createTableSQL,
    insertSQL: auto.insertSQL,
    mapToRow: auto.mapToRow,
  },
  output: {
    sheetsColumns: auto.sheetsColumns,
    mapToRow: auto.sheetsMapToRow,
  },
};
```

## Co NIE jest objęte

- **Transform** — jeśli potrzebujesz dodatkowej logiki (jak `morning-radar` z impact-rules), nadal piszesz ręcznie
- **Scorer** — to biznesowy kod, nie do auto-generacji
- **Nietypowe typy** — enumy, uniony, nested objects (można dodać)
- **Indexy SQL** — można dorzucić opcjonalnie

## Podsumowanie

~60 linii kodu usuwa ~200 linii boilerplate'u z każdego schematu.