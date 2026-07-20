import type { PipelineStep, PipelineContext, PipelineState } from "../../jobs/pipeline.types.js";
import type { SchemaDefinition } from "../schema.types.js";
import { ensureSheetTab, formatSheetTab } from "../../sheets/index.js";

/**
 * Generic Google Sheets output step.
 *
 * Uses the schema's `output.sheetsColumns`, `output.mapToRow`, and
 * `output.sheetTabName` to write results generically.
 */
export class SchemaSheetsOutputStep implements PipelineStep {
  readonly name = "SheetsOutput";

  private readonly schema: SchemaDefinition;

  constructor(schema: SchemaDefinition) {
    this.schema = schema;
  }

  async execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("SheetsOutput", `Writing to sheets for schema: ${this.schema.name}`);

    if (ctx.sheets === null || ctx.spreadsheetId === null) {
      ctx.logger.info("SheetsOutput", "Google Sheets not configured — skipping");
      return;
    }

    const tabName = this.schema.output.sheetTabName ?? this.schema.name;

    // Ensure the sheet tab exists
    const ok = await ensureSheetTab(ctx.sheets, ctx.spreadsheetId, tabName);
    if (!ok) {
      ctx.errors.push(`Cannot ensure sheet tab "${tabName}"`);
      ctx.logger.error("SheetsOutput", `Cannot ensure sheet tab "${tabName}" — disabling sheets`);
      return;
    }

    // Get the data to write (use transformed data if available, otherwise classifications)
    const data = state.signals.length > 0 ? state.signals : state.classifications;

    if (data.length === 0) {
      ctx.logger.info("SheetsOutput", "No data to write");
      return;
    }

    // Build rows: header + data
    const header = this.schema.output.sheetsColumns;
    const rows = data.map((item: any) => this.schema.output.mapToRow(item));

    // Write to sheets
    const sheets = ctx.sheets;
    const spreadsheetId = ctx.spreadsheetId;

    const startTime = Date.now();
    const appendResult = await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: tabName,
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: [header, ...rows],
      },
    });

    ctx.usageTracker.record({
      service: "google_sheets",
      operation: "appendToSheet",
      durationMs: Date.now() - startTime,
      httpStatus: appendResult.status,
    });

    // Format the sheet tab
    await formatSheetTab(ctx.sheets, ctx.spreadsheetId, tabName, {
      columnCount: header.length,
      wrapColumns: [header.length - 1], // Wrap the last column (usually reason/summary)
    }).catch(() => {
      // Formatting is optional — don't fail if it errors
    });

    ctx.logger.info("SheetsOutput", `Wrote ${rows.length} rows to tab "${tabName}"`);
  }
}