import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";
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

    const tabName = await this.ensureSheetTab(ctx);
    if (!tabName) return;

    const data = this.getDataFromState(state);
    if (data.length === 0) {
      ctx.logger.info("SheetsOutput", "No data to write");
      return;
    }

    await this.writeRows(ctx, tabName, data);
    await this.formatTab(ctx, tabName);
  }

  /**
   * Ensure the sheet tab exists and return its name.
   */
  private async ensureSheetTab(ctx: PipelineContext): Promise<string | null> {
    const output = this.schema.output!;
    const tabName = output.sheetTabName ?? this.schema.name;

    const ok = await ensureSheetTab(ctx.sheets!, ctx.spreadsheetId!, tabName);
    if (!ok) {
      ctx.errors.push(`Cannot ensure sheet tab "${tabName}"`);
      ctx.logger.error("SheetsOutput", `Cannot ensure sheet tab "${tabName}" — disabling sheets`);
      return null;
    }

    return tabName;
  }

  /**
   * Extract data from pipeline state.
   */
  private getDataFromState(state: PipelineState): Record<string, unknown>[] {
    const sd = state.schemaData as Record<string, unknown> | undefined;
    const signals = sd?.signals as Record<string, unknown>[] | undefined;
    if (signals && signals.length > 0) return signals;

    const classifications = sd?.classifications as Record<string, unknown>[] | undefined;
    return classifications ?? [];
  }

  /**
   * Write header + data rows to the sheet.
   */
  private async writeRows(
    ctx: PipelineContext,
    tabName: string,
    data: Record<string, unknown>[],
  ): Promise<void> {
    const output = this.schema.output!;
    const header = output.sheetsColumns;
    const rows = data.map((item) => output.mapToRow(item));

    const startTime = Date.now();
    const appendResult = await ctx.sheets!.spreadsheets.values.append({
      spreadsheetId: ctx.spreadsheetId!,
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

    ctx.logger.info("SheetsOutput", `Wrote ${rows.length} rows to tab "${tabName}"`);
  }

  /**
   * Format the sheet tab (optional — errors are silently ignored).
   */
  private async formatTab(
    ctx: PipelineContext,
    tabName: string,
  ): Promise<void> {
    const output = this.schema.output!;
    const header = output.sheetsColumns;

    await formatSheetTab(ctx.sheets!, ctx.spreadsheetId!, tabName, {
      columnCount: header.length,
      wrapColumns: [header.length - 1],
    }).catch(() => {
      // Formatting is optional
    });
  }
}