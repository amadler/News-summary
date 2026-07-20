import type { PipelineStep, PipelineContext, PipelineState } from "../../jobs/pipeline.types.js";
import type { RawNewsItem } from "../../data/models.js";
import { rankAndCap } from "../../filters/scoring.js";
import { env } from "../../config/env.js";

/**
 * Schema-configurable scoring step.
 *
 * Uses the schema's `scorer` function instead of the hardcoded scoring.
 * Still caps at MAX_LLM_NEWS from env config.
 */
export class SchemaScoringStep implements PipelineStep {
  readonly name = "Scoring";

  private readonly scorer: (item: RawNewsItem) => number;

  constructor(scorer: (item: RawNewsItem) => number) {
    this.scorer = scorer;
  }

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("Scoring", "Scoring and ranking with schema scorer");

    const before = state.scoredNews.length;

    // Apply the schema's scorer and sort
    const scored = state.scoredNews
      .map((item) => ({ item, score: this.scorer(item) }))
      .filter((entry) => entry.score >= 3)
      .sort((a, b) => b.score - a.score)
      .slice(0, env.MAX_LLM_NEWS)
      .map((entry) => entry.item);

    state.scoredNews = scored;

    ctx.logger.info(
      "Scoring",
      `${state.scoredNews.length}/${before} passed scoring (score >= 3, max ${env.MAX_LLM_NEWS})`,
    );

    return Promise.resolve();
  }
}