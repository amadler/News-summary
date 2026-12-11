import type Database from "better-sqlite3";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";
import type { SchemaDefinition } from "../schema.types.js";

/**
 * NEW generic save results step.
 *
 * Saves transformed data to the schema's per-schema SQLite database.
 * Uses `schema.storage.createTableSQL`, `schema.storage.insertSQL`,
 * and `schema.storage.mapToRow` to persist data generically.
 */
export class SaveResultsStep implements PipelineStep {
  readonly name = "SaveResults";

  private readonly schema: SchemaDefinition;

  constructor(schema: SchemaDefinition) {
    this.schema = schema;
  }

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("SaveResults", `Saving results to schema DB: ${this.schema.name}`);

    // Ensure the storage table exists
    this.ensureTable(ctx.db);

    // Get the data to save from schemaData
    const sd = state.schemaData as any;
    const data = sd?.signals?.length > 0 ? sd.signals : sd?.classifications ?? [];

    if (data.length === 0) {
      ctx.logger.info("SaveResults", "No data to save");
      return Promise.resolve();
    }

    // Insert each item
    const storage = this.schema.storage!;
    const insertStmt = ctx.db.prepare(storage.insertSQL);

    const insertMany = ctx.db.transaction((items: any[]) => {
      let count = 0;
      for (const item of items) {
        const row = storage.mapToRow(item);
        try {
          insertStmt.run(row);
          count++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          ctx.logger.error("SaveResults", `Failed to save item: ${msg}`);
        }
      }
      return count;
    });

    const saved = insertMany(data);
    ctx.logger.info("SaveResults", `Saved ${saved}/${data.length} items`);

    return Promise.resolve();
  }

  /**
   * Ensure the storage table exists.
   */
  private ensureTable(db: Database.Database): void {
    const storage = this.schema.storage!;
    db.exec(storage.createTableSQL);

    if (storage.createIndexesSQL) {
      db.exec(storage.createIndexesSQL);
    }
  }
}