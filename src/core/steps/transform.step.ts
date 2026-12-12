import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";
import type { SchemaDefinition } from "../schema.types.js";

/**
 * Optional transform step.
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

    const classifications = this.getClassifications(state);
    const transformed = this.applyTransform(classifications, state);

    state.schemaData = {
      ...(state.schemaData as Record<string, unknown> | undefined),
      signals: transformed,
    };

    ctx.logger.info("Transform", `Transformed ${transformed.length} items`);

    return Promise.resolve();
  }

  /**
   * Extract classifications from pipeline state.
   */
  private getClassifications(state: PipelineState): Record<string, unknown>[] {
    const sd = state.schemaData as Record<string, unknown> | undefined;
    return (sd?.classifications as Record<string, unknown>[]) ?? [];
  }

  /**
   * Apply the schema's transform function to each classification.
   */
  private applyTransform(
    classifications: Record<string, unknown>[],
    state: PipelineState,
  ): unknown[] {
    return classifications.map((classification, index) => {
      const originalNews = state.scoredNews[index];
      return this.schema.transform!(classification, originalNews);
    });
  }
}