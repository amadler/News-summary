/**
 * autoSchema — helper do generowania storage/output/prompt z Zod schema.
 *
 * Każdy schema woła tę funkcję zamiast pisać ręcznie SQL, mapowanie i prompt.
 *
 * @example
 * ```ts
 * const auto = autoSchema("gpu_prices", OutputSchema);
 *
 * const schema: SchemaDefinition = {
 *   name: "gpu-prices",
 *   fetchers: [...],
 *   llm: { outputSchema: OutputSchema },
 *   storage: auto.storage,   // ← 1 linia zamiast 50
 *   output: auto.output,     // ← 1 linia zamiast 40
 * };
 * ```
 */

import { z } from "zod";

// ── Typy pomocnicze ─────────────────────────────────────

export interface AutoStorage {
  createTableSQL: string;
  insertSQL: string;
  mapToRow: (item: Record<string, unknown>) => Record<string, unknown>;
  createIndexesSQL?: string;
}

export interface AutoOutput {
  sheetsColumns: string[];
  mapToRow: (item: Record<string, unknown>) => (string | number | boolean)[];
  sheetTabName?: string;
}

export interface AutoResult {
  storage: AutoStorage;
  output: AutoOutput;
  systemPrompt: string;
}

// ── Mapowanie Zod → SQL ─────────────────────────────────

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

// ── Główna funkcja ──────────────────────────────────────

export function autoSchema(
  tableName: string,
  zodSchema: z.ZodObject<any>,
): AutoResult {
  const shape = zodSchema.shape;
  const fields = Object.entries(shape) as [string, z.ZodTypeAny][];

  // ── 1. CREATE TABLE ────────────────────────────────────
  const columns: string[] = ["  id TEXT PRIMARY KEY"];

  for (const [key, type] of fields) {
    const colName = camelToSnake(key);
    const sqlType = zodTypeToSqlType(type);
    columns.push(`  ${colName} ${sqlType}`);
  }
  columns.push("  created_at TEXT NOT NULL");

  const createTableSQL = [
    `CREATE TABLE IF NOT EXISTS ${tableName} (`,
    columns.join(",\n"),
    ");",
  ].join("\n");

  // ── 2. INSERT ──────────────────────────────────────────
  const colNames = ["id", ...fields.map(([k]) => camelToSnake(k)), "created_at"];

  const placeholders = ["@id", ...fields.map(([k]) => `@${k}`), "@createdAt"];

  const insertSQL = `INSERT INTO ${tableName} (${colNames.join(", ")})\nVALUES (${placeholders.join(", ")})`;

  // ── 3. mapToRow (dla SQLite) ──────────────────────────
  const mapToRow = (
    item: Record<string, unknown>,
  ): Record<string, unknown> => {
    const row: Record<string, unknown> = {
      id: item.id ?? "",
    };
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

  // ── 4. Sheets columns ─────────────────────────────────
  const sheetsColumns = fields.map(([key]) => {
    // camelCase → "Camel Case"
    return key
      .replace(/^[a-z]/, (l) => l.toUpperCase())
      .replace(/[A-Z]/g, (l) => ` ${l}`);
  });
  sheetsColumns.unshift("Date");

  // ── 5. sheetsMapToRow ─────────────────────────────────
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

  // ── 6. System prompt (auto z .describe()) ─────────────
  const fieldDescriptions = fields
    .map(([key, type]) => {
      const desc =
        type.description ||
        key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, " $1");
      return `- "${key}": ${desc}`;
    })
    .join("\n");

  const systemPrompt = [
    "You are a data extraction system.",
    "Extract structured data from each input and return valid JSON.",
    "Always respond with ONLY a JSON object — no markdown, no explanations.",
    "",
    "Fields to extract:",
    fieldDescriptions,
  ].join("\n");

  // ── Wynik ─────────────────────────────────────────────
  return {
    storage: {
      createTableSQL,
      insertSQL,
      mapToRow,
    },
    output: {
      sheetsColumns,
      mapToRow: sheetsMapToRow,
    },
    systemPrompt,
  };
}