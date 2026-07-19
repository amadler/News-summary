import { rankAndCap } from "../../filters/scoring.js";
import { env } from "../../config/env.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 5: Score and rank news items.
 * Applies rankAndCap with minimum score of 3 and max items from env.
 */
export class ScoringStep implements PipelineStep {
  readonly name = "Scoring";

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("Scoring", "Scoring and ranking");

    const before = state.scoredNews.length;
    state.scoredNews = rankAndCap(state.scoredNews, env.MAX_LLM_NEWS, 3);
    ctx.logger.info(
      "Scoring",
      `${state.scoredNews.length}/${before} passed scoring (score >= 3, max ${env.MAX_LLM_NEWS})`,
    );

    return Promise.resolve();
  }
}
