import { saveRawNews } from "../../storage/processed-news.repository.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 3: Save raw news items to SQLite.
 * Skips duplicates based on URL uniqueness.
 */
export class SaveRawNewsStep implements PipelineStep {
  readonly name = "SaveRawNews";

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("SaveRawNews", "Saving raw news to SQLite");

    const savedCount = saveRawNews(ctx.db, state.allNews);
    ctx.logger.info(
      "SaveRawNews",
      `Saved ${savedCount} new items (${state.allNews.length - savedCount} duplicates skipped)`,
    );

    return Promise.resolve();
  }
}
