import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";
import type { SchemaDefinition } from "../schema.types.js";
import { LlmExecutor } from "../llm-executor.js";

/**
 * Generic LLM classification step.
 *
 * Uses the schema's `llm.systemPrompt` and `llm.outputSchema` to configure
 * the LLM call. Falls back to the secondary provider if the primary fails.
 * Uses the LLM config from the pipeline context (bootstrap).
 */
export class SchemaClassifyStep implements PipelineStep {
  readonly name = "Classify";

  private readonly schema: SchemaDefinition;

  constructor(schema: SchemaDefinition) {
    this.schema = schema;
  }

  async execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("Classify", `LLM extraction using schema: ${this.schema.name}`);

    const executor = new LlmExecutor(ctx.llmConfig, {
      systemPrompt: this.schema.llm.systemPrompt ?? "Extract structured data from the following input.",
      outputSchema: this.schema.llm.outputSchema,
      buildUserPrompt: this.schema.llm.buildUserPrompt,
      usageTracker: ctx.usageTracker,
    });

    const results: Record<string, unknown>[] = [];

    for (const news of state.scoredNews) {
      try {
        const result = await executor.extract(news);
        results.push({ ...result, _newsId: news.id });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        ctx.errors.push(`LLM extraction failed for news ${news.id}: ${msg}`);
        ctx.logger.error("Classify", `Extraction failed for news ${news.id}`, {
          newsId: news.id,
          errorType: err instanceof Error ? err.constructor.name : "Unknown",
        });
      }
    }

    // Store classifications in schemaData
    state.schemaData = { classifications: results };

    ctx.logger.info(
      "Classify",
      `Extracted ${results.length}/${state.scoredNews.length} items successfully`,
    );
  }
}