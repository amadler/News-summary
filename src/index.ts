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
import { loadSchema, discoverSchemas } from "./core/schema.loader.js";
import { runSchemaPipeline } from "./core/pipeline-runner.js";

// ============================================================
// Pipeline step definitions (legacy — for cron mode)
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
// CLI argument parsing
// ============================================================
function parseArgs(): { mode: "cron" | "schema" | "validate" | "list"; schemaName?: string } {
  const args = process.argv.slice(2);

  // Check for --list or --list-schemas first
  if (args.includes("--list") || args.includes("--list-schemas")) {
    return { mode: "list" };
  }

  // Check for --validate <schema-name>
  if (args.includes("--validate")) {
    const idx = args.indexOf("--validate");
    const schemaName = args[idx + 1]?.trim();
    if (!schemaName) {
      console.error("❌ Usage: npm run validate <schema-name>");
      process.exit(1);
    }
    return { mode: "validate", schemaName };
  }

  // If first non-flag arg is a schema name (doesn't start with --)
  const schemaArg = args.find((a) => !a.startsWith("--"))?.trim();
  if (schemaArg) {
    return { mode: "schema", schemaName: schemaArg };
  }

  return { mode: "cron" };
}

// ============================================================
// Main
// ============================================================
async function main(): Promise<void> {
  const parsed = parseArgs();

  // ── List schemas mode (no pipeline, just list) ──────────
  if (parsed.mode === "list") {
    const schemas = discoverSchemas();
    if (schemas.length === 0) {
      console.log("📋 No schemas found in schemas/ directory.");
    } else {
      console.log(`📋 Available schemas (${schemas.length}):`);
      for (const name of schemas) {
        console.log(`  - ${name}`);
      }
    }
    process.exit(0);
  }

  // ── Validate mode (no pipeline, just validate) ──────────
  if (parsed.mode === "validate") {
    const schemaName = parsed.schemaName!;
    console.log(`🔍 Validating schema: "${schemaName}"...`);
    try {
      const schema = await loadSchema(schemaName);
      console.log(`✅ Schema "${schema.name}" is valid: ${schema.description}`);
      console.log(`   Fetchers: ${schema.fetchers.length}`);
      console.log(`   Keywords: ${schema.keywords?.length ?? 0}`);
      console.log(`   Scorer: ${schema.scorer ? "yes" : "no"}`);
      console.log(`   Transform: ${schema.transform ? "yes" : "no"}`);
      console.log(`   Sheets columns: ${schema.output.sheetsColumns.length}`);
    } catch (err) {
      console.error(`❌ Schema validation failed:`, err);
      process.exit(1);
    }
    process.exit(0);
  }

  // ── Schema-agnostic mode ────────────────────────────────
  if (parsed.mode === "schema") {
    const schemaName = parsed.schemaName!;
    console.log(`📋 Loading schema: "${schemaName}"...`);

    try {
      const schema = await loadSchema(schemaName);
      console.log(`✅ Schema "${schema.name}" loaded: ${schema.description}`);

      const deps = await bootstrap();
      const schemaDeps = {
        ...deps,
        fetchers: schema.fetchers,
      };

      await runSchemaPipeline(schemaDeps, schema);
      deps.db.close();
      console.log(`👋 Schema "${schemaName}" pipeline finished`);
    } catch (err) {
      console.error(`❌ Schema pipeline failed:`, err);
      process.exit(1);
    }
    return;
  }

  // ── Legacy cron mode ────────────────────────────────────
  const deps = await bootstrap();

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