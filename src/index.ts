import cron from "node-cron";
import { env } from "./config/env.js";
import { bootstrap } from "./bootstrap.js";
import { runMorningRadar } from "./jobs/morning-radar.job.js";
import { FetchNewsStep } from "./jobs/steps/fetch-news.step.js";
import { DeduplicateStep } from "./jobs/steps/deduplicate.step.js";
import { SaveRawNewsStep } from "./jobs/steps/save-raw-news.step.js";
import { KeywordFilterStep } from "./jobs/steps/keyword-filter.step.js";
import { ScoringStep } from "./jobs/steps/scoring.step.js";
import { ClassifyStep } from "./jobs/steps/classify.step.js";
import { MapToAssetsStep } from "./jobs/steps/map-to-assets.step.js";
import { SaveSignalsStep } from "./jobs/steps/save-signals.step.js";
import { SheetsOutputStep } from "./jobs/steps/sheets-output.step.js";

// ============================================================
// Pipeline step definitions
// ============================================================
const pipelineSteps = [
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

// ============================================================
// Main
// ============================================================
async function main(): Promise<void> {
  const deps = await bootstrap();

  // ── Schedule the pipeline ──────────────────────────────
  const cronSchedule = env.CRON_SCHEDULE;
  const timezone = env.TIMEZONE;

  console.log(`⏰ Scheduling pipeline: cron="${cronSchedule}" tz="${timezone}"`);

  const task = cron.schedule(
    cronSchedule,
    () => {
      console.log("⏰ Cron fired — running Morning Radar pipeline...");
      runMorningRadar(deps, pipelineSteps).catch((err) => {
        console.error("❌ Unhandled pipeline error:", err);
      });
    },
    {
      scheduled: true,
      timezone,
    },
  );

  console.log("🚀 Morning Radar started. Waiting for schedule...");

  // ── Graceful shutdown ─────────────────────────────────
  const shutdown = () => {
    console.log("\n🛑 Shutting down Morning Radar...");
    task.stop();
    deps.db.close();
    console.log("👋 Goodbye!");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// ── Run ──────────────────────────────────────────────────
main().catch((err) => {
  console.error("❌ Fatal error during startup:", err);
  process.exit(1);
});