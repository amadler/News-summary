import type { EventClassification } from "../../data/models.js";
import { updateRawNewsStatus } from "../../storage/processed-news.repository.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 6: Classify each scored news item using the primary LLM classifier.
 * Falls back to the secondary classifier if the primary fails.
 * Stores EventClassification[] in state.classifications.
 */
export class ClassifyStep implements PipelineStep {
  readonly name = "Classify";

  async execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("Classify", "LLM classification");

    const classifications: EventClassification[] = [];

    for (const news of state.scoredNews) {
      try {
        // Try primary classifier first
        const classification = await ctx.primaryClassifier.classify(news);
        classifications.push(classification);
        updateRawNewsStatus(ctx.db, news.id, "classified");
      } catch (primaryErr) {
        // Fallback to secondary classifier
        ctx.logger.warn(
          "Classify",
          `Primary classifier failed for "${news.title.slice(0, 60)}...", trying fallback...`,
          { newsId: news.id },
        );
        try {
          const classification = await ctx.fallbackClassifier.classify(news);
          classifications.push(classification);
          updateRawNewsStatus(ctx.db, news.id, "classified");
        } catch (fallbackErr) {
          const msg = fallbackErr instanceof Error
            ? fallbackErr.message
            : String(fallbackErr);
          ctx.errors.push(`LLM classification failed for news ${news.id}: ${msg}`);
          updateRawNewsStatus(ctx.db, news.id, "error");
          ctx.logger.error("Classify", `Both classifiers failed for news ${news.id}`, {
            newsId: news.id,
            errorType: fallbackErr instanceof Error ? fallbackErr.constructor.name : "Unknown",
          });
        }
      }
    }

    state.classifications = classifications;

    ctx.logger.info(
      "Classify",
      `Classified ${classifications.length}/${state.scoredNews.length} items successfully`,
    );
  }
}
