import type Database from "better-sqlite3";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";
import type { SchemaDefinition } from "../schema.types.js";

/**
 * Generic save results step.
 *
 * Saves transformed data to the schema's per-schema SQLite database.
 */
export class SaveResultsStep implements PipelineStep {
  readonly name = "SaveResults";

  private readonly schema: SchemaDefinition;

  constructor(schema: SchemaDefinition) {
    this.schema = schema;
  }

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("SaveResults", `Saving results to schema DB: ${this.schema.name}`);

    this.ensureTable(ctx.db);

    const data = this.getDataFromState(state);

    if (data.length === 0) {
      ctx.logger.info("SaveResults", "No data to save");
      return Promise.resolve();
    }

    const saved = this.insertData(ctx, data);
    ctx.logger.info("SaveResults", `Saved ${saved}/${data.length} items`);

    return Promise.resolve();
  }

  /**
   * Extract data from pipeline state (signals or classifications).
   */
  private getDataFromState(state: PipelineState): Record<string, unknown>[] {
    const sd = state.schemaData as Record<string, unknown> | undefined;
    const signals = sd?.signals as Record<string, unknown>[] | undefined;
    if (signals && signals.length > 0) return signals;

    const classifications = sd?.classifications as Record<string, unknown>[] | undefined;
    return classifications ?? [];
  }

  /**
   * Insert all data items in a single transaction.
   */
  private insertData(
    ctx: PipelineContext,
    data: Record<string, unknown>[],
  ): number {
    const storage = this.schema.storage!;
    const insertStmt = ctx.db.prepare(storage.insertSQL);

    const insertMany = ctx.db.transaction((items: Record<string, unknown>[]) => {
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

    return insertMany(data);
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