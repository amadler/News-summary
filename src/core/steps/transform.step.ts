import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";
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

    const classifications = (state.schemaData as any)?.classifications ?? [];
    const transformed = classifications.map((classification: any, index: number) => {
      const originalNews = state.scoredNews[index];
      return this.schema.transform!(classification, originalNews);
    });

    // Store transformed data in schemaData for downstream steps
    state.schemaData = { ...(state.schemaData as any), signals: transformed };

    ctx.logger.info("Transform", `Transformed ${transformed.length} items`);

    return Promise.resolve();
  }
}