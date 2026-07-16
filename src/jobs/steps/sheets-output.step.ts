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
    console.log("📊 Step 9/9: Writing to Google Sheets...");

    if (ctx.sheets === null || ctx.spreadsheetId === null) {
      console.log("  ⚠️ Google Sheets not configured — skipping step 9");
      return;
    }

    // Ensure all required sheet tabs exist before writing
    const tabs = [
      { name: SHEET_TAB_EVENTS, label: "Events" },
      { name: SHEET_TAB_ASSET_MAP, label: "AssetMap" },
      { name: SHEET_TAB_MORNING_BRIEF, label: "MorningBrief" },
    ];

    for (const tab of tabs) {
      const ok = await ensureSheetTab(ctx.sheets, ctx.spreadsheetId, tab.name);
      if (!ok) {
        ctx.errors.push(`Cannot ensure sheet tab "${tab.label}"`);
        console.error(`  ❌ Cannot ensure sheet tab "${tab.label}" — disabling sheets`);
        return;
      }
    }

    // ── Events ──
    const eventsResult = await appendEvents(ctx.sheets, ctx.spreadsheetId, state.signals);
    if (!eventsResult.success) {
      ctx.errors.push(`appendEvents: ${eventsResult.error ?? "unknown error"}`);
    } else {
      await formatSheetTab(ctx.sheets, ctx.spreadsheetId, SHEET_TAB_EVENTS, {
        columnCount: 16,
        wrapColumns: [8, 15], // summary, reason
      });
    }

    // ── AssetMap ──
    const assetMapResult = await appendAssetMap(ctx.sheets, ctx.spreadsheetId, state.signals);
    if (!assetMapResult.success) {
      ctx.errors.push(`appendAssetMap: ${assetMapResult.error ?? "unknown error"}`);
    } else {
      await formatSheetTab(ctx.sheets, ctx.spreadsheetId, SHEET_TAB_ASSET_MAP, {
        columnCount: 13,
        wrapColumns: [10], // reason
      });
    }

    // ── MorningBrief ──
    const briefResult = await appendMorningBrief(
      ctx.sheets,
      ctx.spreadsheetId,
      state.signals,
      env.MAX_BRIEF_ROWS,
    );
    if (!briefResult.success) {
      ctx.errors.push(`appendMorningBrief: ${briefResult.error ?? "unknown error"}`);
    } else {
      await formatSheetTab(ctx.sheets, ctx.spreadsheetId, SHEET_TAB_MORNING_BRIEF, {
        columnCount: 11,
        wrapColumns: [5, 6, 7, 8, 9], // shortSummary, marketsToWatch, expectedReaction, whyItMatters, riskNote
      });
    }

    console.log("  ✅ Google Sheets updated successfully");
  }
}
