import type { PipelineStep, PipelineContext, PipelineState } from "../../jobs/pipeline.types.js";
import { filterByKeywords } from "../../filters/keyword-filter.js";

/**
 * Schema-configurable keyword filter step.
 *
 * Uses the schema's `keywords` array instead of the hardcoded env-based keywords.
 */
export class SchemaKeywordFilterStep implements PipelineStep {
  readonly name = "KeywordFilter";

  private readonly keywords: string[];

  constructor(keywords: string[]) {
    this.keywords = keywords;
  }

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("KeywordFilter", `Applying keyword filter (${this.keywords.length} keywords)`);

    const before = state.allNews.length;
    state.scoredNews = filterByKeywords(state.allNews);
    ctx.logger.info("KeywordFilter", `${state.scoredNews.length}/${before} passed keyword filter`);

    return Promise.resolve();
  }
}