import { filterByKeywords } from "../../filters/keyword-filter.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 4: Apply keyword filter — keep only news mentioning relevant actors/themes.
 */
export class KeywordFilterStep implements PipelineStep {
  readonly name = "KeywordFilter";

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    console.log("🔍 Step 4/9: Applying keyword filter...");

    const before = state.allNews.length;
    state.scoredNews = filterByKeywords(state.allNews);
    console.log(`  ✅ ${state.scoredNews.length}/${before} passed keyword filter`);

    return Promise.resolve();
  }
}
