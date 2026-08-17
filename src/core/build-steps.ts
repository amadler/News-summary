import type { SchemaDefinition } from "./schema.types.js";
import type { PipelineStep } from "../jobs/pipeline.types.js";
import { DeduplicateStep } from "../jobs/steps/deduplicate.step.js";
import { SaveRawNewsStep } from "../jobs/steps/save-raw-news.step.js";
import { SchemaKeywordFilterStep } from "./steps/keyword-filter.step.js";
import { SchemaScoringStep } from "./steps/scoring.step.js";
import { SchemaClassifyStep } from "./steps/classify.step.js";
import { TransformStep } from "./steps/transform.step.js";
import { SaveResultsStep } from "./steps/save-results.step.js";
import { SchemaSheetsOutputStep } from "./steps/sheets-output.step.js";
import { FetchNewsStep } from "./steps/fetch-news.step.js";

/**
 * Build a pipeline step array from a SchemaDefinition.
 *
 * The pipeline follows a fixed 4-phase structure:
 *   1. Fetch → Deduplicate → SaveRawNews
 *   2. KeywordFilter (optional) → Scoring (optional)
 *   3. Classify → Transform (optional)
 *   4. SaveResults → SheetsOutput
 *
 * Steps that are not applicable (based on schema config) are skipped.
 *
 * @param schema - The schema definition to build steps from
 * @returns An array of PipelineStep instances
 */
export function buildSteps(schema: SchemaDefinition): PipelineStep[] {
  const steps: PipelineStep[] = [];

  // ── Phase 1: Fetch ───────────────────────────────────────
  steps.push(
    new FetchNewsStep({
      query: schema.defaultQuery,
      maxItems: schema.maxItems,
    }),
  );
  steps.push(new DeduplicateStep());
  steps.push(new SaveRawNewsStep());

  // // ── Phase 2: Filter & Score (optional) ───────────────────
  // if (schema.keywords && schema.keywords.length > 0) {
  //   steps.push(new SchemaKeywordFilterStep(schema.keywords));
  // }

  // if (schema.scorer) {
  //   steps.push(new SchemaScoringStep(schema.scorer));
  // }

  // // ── Phase 3: Extract ─────────────────────────────────────
  // steps.push(new SchemaClassifyStep(schema));
  // steps.push(new TransformStep(schema));

  // // ── Phase 4: Output ──────────────────────────────────────
  // steps.push(new SaveResultsStep(schema));
  // steps.push(new SchemaSheetsOutputStep(schema));

  return steps;
}