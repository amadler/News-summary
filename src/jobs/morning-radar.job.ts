import type { PipelineStep, PipelineContext, PipelineState } from "./pipeline.types.js";
import type { BootstrapResult } from "../bootstrap.js";
import { PipelineLogger } from "../usage/pipeline-logger.js";
import { env } from "../config/env.js";

/**
 * Run the Morning Radar pipeline by executing each step in sequence.
 *
 * Each step is wrapped in try/catch so that a failure in one step
 * does not block subsequent steps. Errors are collected in the context
 * and persisted via PipelineLogger.
 *
 * @param deps - Bootstrapped infrastructure dependencies
 * @param steps - Array of pipeline steps to execute in order
 */
export async function runMorningRadar(
  deps: BootstrapResult,
  steps: PipelineStep[],
): Promise<void> {
  const logger = new PipelineLogger(deps.db);

  const ctx: PipelineContext = {
    db: deps.db,
    fetchers: deps.fetchers,
    primaryClassifier: deps.primaryClassifier,
    fallbackClassifier: deps.fallbackClassifier,
    llmConfig: deps.llmConfig,
    sheets: deps.sheets,
    spreadsheetId: deps.spreadsheetId,
    errors: [],
    logger,
    usageTracker: deps.usageTracker,
  };

  const state: PipelineState = {
    allNews: [],
    scoredNews: [],
    classifications: [],
    signals: [],
  };

  logger.info("Pipeline", "Starting Morning Radar pipeline");

  for (const step of steps) {
    const startTime = Date.now();
    try {
      logger.info(step.name, "Starting step");
      await step.execute(ctx, state);
      logger.info(step.name, `Completed in ${Date.now() - startTime}ms`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      ctx.errors.push(`Step "${step.name}" failed: ${msg}`);
      logger.error(step.name, `Failed after ${Date.now() - startTime}ms: ${msg}`, {
        errorType: err instanceof Error ? err.constructor.name : "Unknown",
        stackTrace: err instanceof Error ? err.stack : undefined,
      });
    }
  }

  // ============================================================
  // Summary
  // ============================================================
  logger.printErrorSummary();

  if (ctx.errors.length === 0) {
    logger.info("Pipeline", "Morning radar completed successfully");
  } else {
    logger.warn("Pipeline", `Morning radar completed with ${ctx.errors.length} error(s)`);
  }

  // Usage tracking summary
  if (env.ENABLE_USAGE_TRACKING) {
    ctx.usageTracker.printSummary();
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