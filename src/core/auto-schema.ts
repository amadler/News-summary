/**
 * autoSchema — helper do generowania storage/output/prompt z Zod schema.
 *
 * Każdy schema woła tę funkcję zamiast pisać ręcznie SQL, mapowanie i prompt.
 */
import { z } from "zod";

// ── Typy pomocnicze ─────────────────────────────────────

type SheetsRow = (string | number | boolean)[];

export interface AutoStorage {
  createTableSQL: string;
  insertSQL: string;
  mapToRow: (item: Record<string, unknown>) => Record<string, unknown>;
  createIndexesSQL?: string;
}

export interface AutoOutput {
  sheetsColumns: string[];
  mapToRow: (item: Record<string, unknown>) => SheetsRow;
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
  if (type instanceof z.ZodArray) return "TEXT";
  if (type instanceof z.ZodEnum) return "TEXT";
  if (type instanceof z.ZodUnion) return "TEXT";
  return "TEXT";
}

function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, (l) => `_${l.toLowerCase()}`);
}

// ── Generowanie CREATE TABLE ────────────────────────────

function generateCreateTableSQL(
  tableName: string,
  fields: [string, z.ZodTypeAny][],
): string {
  const columns: string[] = ["  id TEXT PRIMARY KEY"];

  for (const [key, type] of fields) {
    const colName = camelToSnake(key);
    const sqlType = zodTypeToSqlType(type);
    columns.push(`  ${colName} ${sqlType}`);
  }
  columns.push("  created_at TEXT NOT NULL");

  return [
    `CREATE TABLE IF NOT EXISTS ${tableName} (`,
    columns.join(",\n"),
    ");",
  ].join("\n");
}

// ── Generowanie INSERT ──────────────────────────────────

function generateInsertSQL(
  tableName: string,
  fields: [string, z.ZodTypeAny][],
): string {
  const colNames = ["id", ...fields.map(([k]) => camelToSnake(k)), "created_at"];
  const placeholders = ["@id", ...fields.map(([k]) => `@${k}`), "@createdAt"];
  return `INSERT INTO ${tableName} (${colNames.join(", ")})\nVALUES (${placeholders.join(", ")})`;
}

// ── Generowanie mapToRow ────────────────────────────────

function generateMapToRow(
  fields: [string, z.ZodTypeAny][],
): (item: Record<string, unknown>) => Record<string, unknown> {
  return (item: Record<string, unknown>): Record<string, unknown> => {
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
}

// ── Generowanie sheets columns ──────────────────────────

function generateSheetsColumns(fields: [string, z.ZodTypeAny][]): string[] {
  const columns = fields.map(([key]) => {
    return key
      .replace(/^[a-z]/, (l) => l.toUpperCase())
      .replace(/[A-Z]/g, (l) => ` ${l}`);
  });
  columns.unshift("Date");
  return columns;
}

// ── Generowanie sheets mapToRow ─────────────────────────

function generateSheetsMapToRow(
  fields: [string, z.ZodTypeAny][],
): (item: Record<string, unknown>) => SheetsRow {
  return (item: Record<string, unknown>): SheetsRow => {
    const row: SheetsRow = [new Date().toISOString()];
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
}

// ── Generowanie system prompt ───────────────────────────

function generateSystemPrompt(fields: [string, z.ZodTypeAny][]): string {
  const fieldDescriptions = fields
    .map(([key, type]) => {
      const desc =
        type.description ||
        key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, " $1");
      return `- "${key}": ${desc}`;
    })
    .join("\n");

  return [
    "You are a data extraction system.",
    "Extract structured data from each input and return valid JSON.",
    "Always respond with ONLY a JSON object — no markdown, no explanations.",
    "",
    "Fields to extract:",
    fieldDescriptions,
  ].join("\n");
}

// ── Główna funkcja ──────────────────────────────────────

export function autoSchema(
  tableName: string,
  zodSchema: z.ZodObject<Record<string, z.ZodTypeAny>>,
): AutoResult {
  const shape = zodSchema.shape;
  const fields = Object.entries(shape) as [string, z.ZodTypeAny][];

  const createTableSQL = generateCreateTableSQL(tableName, fields);
  const insertSQL = generateInsertSQL(tableName, fields);
  const mapToRow = generateMapToRow(fields);
  const sheetsColumns = generateSheetsColumns(fields);
  const sheetsMapToRow = generateSheetsMapToRow(fields);
  const systemPrompt = generateSystemPrompt(fields);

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