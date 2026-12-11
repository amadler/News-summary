import { deduplicate } from "../../filters/dedupe.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 2: Deduplicate news across sources by URL and headline similarity.
 */
export class DeduplicateStep implements PipelineStep {
  readonly name = "Deduplicate";

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("Deduplicate", "Deduplicating news across sources");

    const before = state.allNews.length;
    state.allNews = deduplicate(state.allNews);
    ctx.logger.info("Deduplicate", `${state.allNews.length}/${before} after deduplication`);

    return Promise.resolve();
  }
}
