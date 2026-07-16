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
    console.log("🤖 Step 6/9: LLM classification...");

    const classifications: EventClassification[] = [];

    for (const news of state.scoredNews) {
      try {
        // Try primary classifier first
        const classification = await ctx.primaryClassifier.classify(news);
        classifications.push(classification);
        updateRawNewsStatus(ctx.db, news.id, "classified");
      } catch (primaryErr) {
        // Fallback to secondary classifier
        console.warn(
          `  ⚠️ Primary classifier failed for "${news.title.slice(0, 60)}...", trying fallback...`,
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
          console.error(`  ❌ Both classifiers failed for news ${news.id}`);
        }
      }
    }

    state.classifications = classifications;

    console.log(
      `  ✅ Classified ${classifications.length}/${state.scoredNews.length} items successfully`,
    );
  }
}
