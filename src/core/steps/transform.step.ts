import type { PipelineStep, PipelineContext, PipelineState } from "../../jobs/pipeline.types.js";
import type { SchemaDefinition } from "../schema.types.js";

/**
 * NEW optional transform step.
 *
 * If the schema defines a `transform` function, this step applies it
 * to each LLM output (paired with the original news item by index).
 * If no transform is defined, this step is a no-op.
 */
export class TransformStep implements PipelineStep {
  readonly name = "Transform";

  private readonly schema: SchemaDefinition;

  constructor(schema: SchemaDefinition) {
    this.schema = schema;
  }

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    if (!this.schema.transform) {
      ctx.logger.info("Transform", "No transform defined — skipping");
      return Promise.resolve();
    }

    ctx.logger.info("Transform", "Applying schema transform to LLM outputs");

    const transformed = state.classifications.map((classification, index) => {
      const originalNews = state.scoredNews[index];
      return this.schema.transform!(classification, originalNews);
    });

    // Store transformed data in state for downstream steps
    // We use the classifications field, which now holds the transformed data
    // The downstream steps (SaveResults, SheetsOutput) expect transformed data
    state.signals = transformed as any;

    ctx.logger.info("Transform", `Transformed ${transformed.length} items`);

    return Promise.resolve();
  }
}