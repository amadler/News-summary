import { z } from "zod";
import type { SchemaDefinition } from "./schema.types.js";

/**
 * Runtime Zod schema for validating a SchemaDefinition object.
 *
 * This is a "shape check" — it validates that the structure is correct
 * at runtime, but cannot validate generic type parameters. TypeScript
 * provides compile-time type safety for the generics.
 */
export const SchemaDefinitionSchema = z.object({
  name: z.string().min(1, "Schema name is required"),
  description: z.string().min(1, "Schema description is required"),

  // fetchers is validated by TypeScript — at runtime we just check it's a non-empty array
  fetchers: z
    .array(z.any())
    .min(1, "At least one fetcher is required"),

  // Optional fields
  keywords: z.array(z.string()).optional(),
  scorer: z.function().optional(),

  // LLM config
  llm: z.object({
    systemPrompt: z.string().min(1).optional(),
    outputSchema: z.any().refine(
      (val) => val !== undefined && val !== null,
      "LLM outputSchema is required",
    ),
    buildUserPrompt: z.function().optional(),
  }),

  // Transform (optional)
  transform: z.function().optional(),

  // Storage config (optional — autoSchema generuje z Zod)
  storage: z.object({
    createTableSQL: z.string().min(1, "Storage createTableSQL is required"),
    mapToRow: z.function(),
    insertSQL: z.string().min(1, "Storage insertSQL is required"),
    createIndexesSQL: z.string().optional(),
  }).optional(),

  // Output config (optional — autoSchema generuje z Zod)
  output: z.object({
    sheetsColumns: z.array(z.string()).min(1, "At least one sheets column is required"),
    mapToRow: z.function(),
    sheetTabName: z.string().optional(),
  }).optional(),
});

export type ValidatedSchemaDefinition = z.infer<typeof SchemaDefinitionSchema>;

/**
 * Validate a schema definition at runtime.
 * Throws if the schema is invalid, returns the schema if valid.
 */
export function validateSchema(
  schema: SchemaDefinition,
): SchemaDefinition {
  const result = SchemaDefinitionSchema.safeParse(schema);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Schema validation failed for "${schema.name}": ${issues}`);
  }
  return schema;
}