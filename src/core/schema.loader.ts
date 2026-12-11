import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { validateSchema } from "./schema.validator.js";
import type { SchemaDefinition } from "./schema.types.js";

// Calculate the schemas directory relative to this file
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMAS_DIR = path.resolve(__dirname, "../../schemas");

/**
 * Discover all available schema names by scanning the schemas/ directory.
 * Returns an array of schema names (without .ts extension).
 */
export function discoverSchemas(): string[] {
  if (!fs.existsSync(SCHEMAS_DIR)) {
    return [];
  }

  const names = new Set<string>();

  // Single files: schemas/foo.ts
  const files = fs.readdirSync(SCHEMAS_DIR);
  for (const f of files) {
    if (f.endsWith(".ts") && !f.startsWith("_")) {
      names.add(f.replace(/\.ts$/, ""));
    }
  }

  // Directories: schemas/foo/index.ts
  for (const entry of files) {
    const dirPath = path.join(SCHEMAS_DIR, entry);
    if (fs.statSync(dirPath).isDirectory()) {
      const indexPath = path.join(dirPath, "index.ts");
      if (fs.existsSync(indexPath)) {
        names.add(entry);
      }
    }
  }

  return [...names];
}

/**
 * Dynamically load a schema by name.
 *
 * Uses dynamic import to load the schema file from schemas/<name>.ts.
 * The schema file must export a default export of type SchemaDefinition.
 *
 * @param schemaName - The name of the schema file (without .ts extension)
 * @returns The validated SchemaDefinition
 * @throws If the schema file cannot be found or the schema is invalid
 */
export async function loadSchema(
  schemaName: string,
): Promise<SchemaDefinition> {
  // Try schemas/<name>.ts first, then schemas/<name>/index.ts
  let schemaPath = path.resolve(SCHEMAS_DIR, `${schemaName}.ts`);
  if (!fs.existsSync(schemaPath)) {
    schemaPath = path.resolve(SCHEMAS_DIR, schemaName, "index.ts");
  }

  if (!fs.existsSync(schemaPath)) {
    const available = discoverSchemas();
    const hint =
      available.length > 0
        ? ` Available schemas: ${available.join(", ")}`
        : " No schemas found in schemas/ directory.";

    throw new Error(
      `Schema "${schemaName}" not found.${hint}`,
    );
  }

  // Dynamic import — convert to file:// URL for Windows compatibility
  const schemaUrl = pathToFileURL(schemaPath);
  const mod = await import(schemaUrl);

  if (!mod.default) {
    throw new Error(
      `Schema "${schemaName}" does not have a default export. ` +
        "Each schema file must export a SchemaDefinition as the default export.",
    );
  }

  // Validate at runtime
  return validateSchema(mod.default);
}

/**
 * Convert a file path to a file:// URL.
 * Works on both Windows and Unix.
 */
function pathToFileURL(filePath: string): string {
  // On Windows, convert backslashes to forward slashes and add file:// prefix
  if (process.platform === "win32") {
    const normalized = filePath.replace(/\\/g, "/");
    return `file://${normalized.startsWith("/") ? "" : "/"}${normalized}`;
  }
  return `file://${filePath}`;
}