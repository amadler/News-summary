import cron from "node-cron";
import { env } from "./config/env.js";
import { bootstrap } from "./bootstrap.js";
import { loadSchema, discoverSchemas } from "./core/schema.loader.js";
import { runSchemaPipeline } from "./core/pipeline-runner.js";


async function runSchema(schemaName: string): Promise<void> {
  console.log(`📋 Loading schema: "${schemaName}"...`);
  const schema = await loadSchema(schemaName);

  console.log(
    `✅ Schema "${schema.name}" loaded: ${schema.description}`,
  );

  const deps = await bootstrap();

  try {
    console.log(`🚀 Starting schema pipeline: "${schema.name}"...`);
    await runSchemaPipeline(
      {
        ...deps,
        fetchers: schema.fetchers,
      },
      schema,
    );
    console.log(`✅ Schema "${schema.name}" pipeline finished`);
  } finally {
    deps.db.close();
    console.log("📦 Database connection closed");
  }
}

async function validateSchema(schemaName: string): Promise<void> {
  console.log(`🔍 Validating schema: "${schemaName}"...`);

  const schema = await loadSchema(schemaName);

  console.log(`✅ Schema "${schema.name}" is valid: ${schema.description}`);
  console.log(`   Fetchers: ${schema.fetchers.length}`);
  console.log(`   Keywords: ${schema.keywords?.length ?? 0}`);
  console.log(`   Scorer: ${schema.scorer ? "yes" : "no"}`);
  console.log(`   Transform: ${schema.transform ? "yes" : "no"}`);
  console.log(`   Sheets columns: ${schema.output?.sheetsColumns.length ?? 0}`);
}

function startCron(): void {
  const task = cron.schedule(
    env.CRON_SCHEDULE,
    () => {
      runSchema("morning-radar").catch((err) => {
        console.error("❌ Scheduled schema pipeline failed:", err);
      });
    },
    {
      scheduled: true,
      timezone: env.TIMEZONE,
    },
  );
  console.log("🚀 Morning Radar started. Waiting for schedule...");
  const shutdown = () => {
    console.log("\n🛑 Shutting down Morning Radar...");
    task.stop();
    console.log("👋 Goodbye!");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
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
    try {
      await validateSchema(parsed.schemaName!);
    } catch (err) {
      console.error("❌ Schema validation failed:", err);
      process.exit(1);
    }

    return;
  }

  // ── Schema-agnostic mode ────────────────────────────────
  if (parsed.mode === "schema") {
    try {
      await runSchema(parsed.schemaName!);
    } catch (err) {
      console.error("❌ Schema pipeline failed:", err);
      process.exit(1);
    }

    return;
  }

  // ── Schema cron mode ─────────────────────────────────────
  startCron();
}

// ── Run ──────────────────────────────────────────────────
main().catch((err) => {
  console.error("❌ Fatal error during startup:", err);
  process.exit(1);
});