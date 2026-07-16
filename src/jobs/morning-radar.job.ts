import type { PipelineStep, PipelineContext, PipelineState } from "./pipeline.types.js";
import type { BootstrapResult } from "../bootstrap.js";

/**
 * Run the Morning Radar pipeline by executing each step in sequence.
 *
 * Each step is wrapped in try/catch so that a failure in one step
 * does not block subsequent steps. Errors are collected in the context
 * and reported at the end.
 *
 * @param deps - Bootstrapped infrastructure dependencies
 * @param steps - Array of pipeline steps to execute in order
 */
export async function runMorningRadar(
  deps: BootstrapResult,
  steps: PipelineStep[],
): Promise<void> {
  const ctx: PipelineContext = {
    db: deps.db,
    fetchers: deps.fetchers,
    primaryClassifier: deps.primaryClassifier,
    fallbackClassifier: deps.fallbackClassifier,
    sheets: deps.sheets,
    spreadsheetId: deps.spreadsheetId,
    errors: [],
  };

  const state: PipelineState = {
    allNews: [],
    scoredNews: [],
    classifications: [],
    signals: [],
  };

  for (const step of steps) {
    try {
      await step.execute(ctx, state);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      ctx.errors.push(`Step "${step.name}" failed: ${msg}`);
      console.error(`  ❌ Step "${step.name}" failed:`, err);
    }
  }

  // ============================================================
  // Summary
  // ============================================================
  if (ctx.errors.length === 0) {
    console.log("✅ Morning radar completed");
  } else {
    console.error(
      `❌ Morning radar completed with errors (${ctx.errors.length} error(s))`,
    );
    for (const err of ctx.errors) {
      console.error(`  - ${err}`);
    }
  }
}

// ──────────────────────────────────────────────
// Main — invoked when this script is run directly (npm run morning)
// ──────────────────────────────────────────────

async function main(): Promise<void> {
  const { bootstrap } = await import("../bootstrap.js");
  const { FetchNewsStep } = await import("./steps/fetch-news.step.js");
  const { DeduplicateStep } = await import("./steps/deduplicate.step.js");
  const { SaveRawNewsStep } = await import("./steps/save-raw-news.step.js");
  const { KeywordFilterStep } = await import("./steps/keyword-filter.step.js");
  const { ScoringStep } = await import("./steps/scoring.step.js");
  const { ClassifyStep } = await import("./steps/classify.step.js");
  const { MapToAssetsStep } = await import("./steps/map-to-assets.step.js");
  const { SaveSignalsStep } = await import("./steps/save-signals.step.js");
  const { SheetsOutputStep } = await import("./steps/sheets-output.step.js");

  const pipelineSteps: PipelineStep[] = [
    new FetchNewsStep(),
    new DeduplicateStep(),
    new SaveRawNewsStep(),
    new KeywordFilterStep(),
    new ScoringStep(),
    new ClassifyStep(),
    new MapToAssetsStep(),
    new SaveSignalsStep(),
    new SheetsOutputStep(),
  ];

  const deps = await bootstrap();
  await runMorningRadar(deps, pipelineSteps);
  deps.db.close();
  console.log("👋 Morning Radar finished");
}

main().catch((err) => {
  console.error("❌ Morning Radar failed:", err);
  process.exit(1);
});