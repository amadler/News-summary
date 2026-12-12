import type Database from "better-sqlite3";
import type { sheets_v4 } from "googleapis";
import type { LLMConfig } from "../llm/types.js";
import type { Fetcher } from "../fetchers/types.js";
import type { PipelineContext, PipelineState } from "./pipeline.types.js";
import type { SchemaDefinition } from "./schema.types.js";
import { PipelineLogger } from "../usage/pipeline-logger.js";
import type { UsageTracker } from "../usage/tracker.js";
import { env } from "../config/env.js";
import { buildSteps } from "./build-steps.js";
import { autoSchema } from "./auto-schema.js";

/**
 * Result of bootstrapping infrastructure for a schema run.
 */
export interface SchemaBootstrapResult {
  db: Database.Database;
  fetchers: Fetcher[];
  llmConfig: LLMConfig;
  sheets: sheets_v4.Sheets | null;
  spreadsheetId: string | null;
  usageTracker: UsageTracker;
}

/**
 * Run a full pipeline for a given schema.
 *
 * 1. Loads the schema
 * 2. Builds pipeline steps from the schema
 * 3. Executes each step in sequence
 * 4. Collects errors and logs results
 */
export async function runSchemaPipeline(
  deps: SchemaBootstrapResult,
  schema: SchemaDefinition,
): Promise<void> {
  const logger = new PipelineLogger(deps.db);

  applyAutoSchema(schema);

  const steps = buildSteps(schema);

  const ctx: PipelineContext = {
    db: deps.db,
    fetchers: deps.fetchers,
    llmConfig: deps.llmConfig,
    sheets: deps.sheets,
    spreadsheetId: deps.spreadsheetId,
    errors: [],
    logger,
    usageTracker: deps.usageTracker,
    schemaName: schema.name,
  };

  const state: PipelineState = {
    allNews: [],
    scoredNews: [],
  };

  logger.info("Pipeline", `Starting schema pipeline: ${schema.name} (${schema.description})`);

  for (const step of steps) {
    await executeStep(step, ctx, state, logger);
  }

  printPipelineSummary(ctx, logger, schema);
}

/**
 * Apply auto-schema fallback for storage/output/prompt if not defined.
 */
function applyAutoSchema(schema: SchemaDefinition): void {
  const llmOutput = schema.llm?.outputSchema;
  if (!llmOutput || typeof llmOutput !== "object" || !("shape" in llmOutput)) {
    return;
  }

  const auto = autoSchema(schema.name.replace(/-/g, "_"), llmOutput as Parameters<typeof autoSchema>[1]);
  if (!schema.storage) {
    (schema as unknown as Record<string, unknown>).storage = auto.storage;
  }
  if (!schema.output) {
    (schema as unknown as Record<string, unknown>).output = auto.output;
  }
  if (!schema.llm.systemPrompt) {
    (schema as unknown as Record<string, unknown>).llm = {
      ...schema.llm,
      systemPrompt: auto.systemPrompt,
    };
  }
}

/**
 * Execute a single pipeline step with timing and error handling.
 */
async function executeStep(
  step: { readonly name: string; execute(ctx: PipelineContext, state: PipelineState): Promise<void> },
  ctx: PipelineContext,
  state: PipelineState,
  logger: PipelineLogger,
): Promise<void> {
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

/**
 * Print pipeline summary and usage tracking.
 */
function printPipelineSummary(
  ctx: PipelineContext,
  logger: PipelineLogger,
  schema: SchemaDefinition,
): void {
  logger.printErrorSummary();

  if (ctx.errors.length === 0) {
    logger.info("Pipeline", `Schema "${schema.name}" completed successfully`);
  } else {
    logger.warn(
      "Pipeline",
      `Schema "${schema.name}" completed with ${ctx.errors.length} error(s)`,
    );
  }

  if (env.ENABLE_USAGE_TRACKING) {
    ctx.usageTracker.printSummary();
  }
}