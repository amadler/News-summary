import { env } from "../../config/env.js";
import {
  appendEvents,
  appendAssetMap,
  appendMorningBrief,
  ensureSheetTab,
  formatSheetTab,
  SHEET_TAB_EVENTS,
  SHEET_TAB_ASSET_MAP,
  SHEET_TAB_MORNING_BRIEF,
} from "../../sheets/index.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 9: Write results to Google Sheets.
 * Ensures all required tabs exist, then appends Events, AssetMap, and MorningBrief.
 * If sheets are not configured, this step is skipped.
 */
export class SheetsOutputStep implements PipelineStep {
  readonly name = "SheetsOutput";

  async execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("SheetsOutput", "Writing to Google Sheets");

    if (ctx.sheets === null || ctx.spreadsheetId === null) {
      ctx.logger.info("SheetsOutput", "Google Sheets not configured — skipping");
      return;
    }

    // Ensure all required sheet tabs exist before writing
    const tabs = [
      { name: SHEET_TAB_EVENTS, label: "Events" },
      { name: SHEET_TAB_ASSET_MAP, label: "AssetMap" },
      { name: SHEET_TAB_MORNING_BRIEF, label: "MorningBrief" },
    ];

    for (const tab of tabs) {
      const startTime = Date.now();
      const ok = await ensureSheetTab(ctx.sheets, ctx.spreadsheetId, tab.name);
      const durationMs = Date.now() - startTime;
      ctx.usageTracker.record({
        service: "google_sheets",
        operation: "ensureSheetTab",
        durationMs,
        httpStatus: ok ? 200 : 400,
      });

      if (!ok) {
        ctx.errors.push(`Cannot ensure sheet tab "${tab.label}"`);
        ctx.logger.error("SheetsOutput", `Cannot ensure sheet tab "${tab.label}" — disabling sheets`);
        return;
      }
    }

    // ── Events ──
    let startTime = Date.now();
    const eventsResult = await appendEvents(ctx.sheets, ctx.spreadsheetId, state.signals);
    ctx.usageTracker.record({
      service: "google_sheets",
      operation: "appendEvents",
      durationMs: Date.now() - startTime,
    });

    if (!eventsResult.success) {
      ctx.errors.push(`appendEvents: ${eventsResult.error ?? "unknown error"}`);
    } else {
      startTime = Date.now();
      await formatSheetTab(ctx.sheets, ctx.spreadsheetId, SHEET_TAB_EVENTS, {
        columnCount: 16,
        wrapColumns: [8, 15], // summary, reason
      });
      ctx.usageTracker.record({
        service: "google_sheets",
        operation: "formatSheetTab",
        durationMs: Date.now() - startTime,
      });
    }

    // ── AssetMap ──
    startTime = Date.now();
    const assetMapResult = await appendAssetMap(ctx.sheets, ctx.spreadsheetId, state.signals);
    ctx.usageTracker.record({
      service: "google_sheets",
      operation: "appendAssetMap",
      durationMs: Date.now() - startTime,
    });

    if (!assetMapResult.success) {
      ctx.errors.push(`appendAssetMap: ${assetMapResult.error ?? "unknown error"}`);
    } else {
      startTime = Date.now();
      await formatSheetTab(ctx.sheets, ctx.spreadsheetId, SHEET_TAB_ASSET_MAP, {
        columnCount: 13,
        wrapColumns: [10], // reason
      });
      ctx.usageTracker.record({
        service: "google_sheets",
        operation: "formatSheetTab",
        durationMs: Date.now() - startTime,
      });
    }

    // ── MorningBrief ──
    startTime = Date.now();
    const briefResult = await appendMorningBrief(
      ctx.sheets,
      ctx.spreadsheetId,
      state.signals,
      env.MAX_BRIEF_ROWS,
    );
    ctx.usageTracker.record({
      service: "google_sheets",
      operation: "appendMorningBrief",
      durationMs: Date.now() - startTime,
    });

    if (!briefResult.success) {
      ctx.errors.push(`appendMorningBrief: ${briefResult.error ?? "unknown error"}`);
    } else {
      startTime = Date.now();
      await formatSheetTab(ctx.sheets, ctx.spreadsheetId, SHEET_TAB_MORNING_BRIEF, {
        columnCount: 11,
        wrapColumns: [5, 6, 7, 8, 9], // shortSummary, marketsToWatch, expectedReaction, whyItMatters, riskNote
      });
      ctx.usageTracker.record({
        service: "google_sheets",
        operation: "formatSheetTab",
        durationMs: Date.now() - startTime,
      });
    }

    ctx.logger.info("SheetsOutput", "Google Sheets updated successfully");
  }
}