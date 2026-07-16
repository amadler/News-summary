import { saveRawNews } from "../../storage/processed-news.repository.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 3: Save raw news items to SQLite.
 * Skips duplicates based on URL uniqueness.
 */
export class SaveRawNewsStep implements PipelineStep {
  readonly name = "SaveRawNews";

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    console.log("💾 Step 3/9: Saving raw news to SQLite...");

    const savedCount = saveRawNews(ctx.db, state.allNews);
    console.log(
      `  ✅ Saved ${savedCount} new items to SQLite (${state.allNews.length - savedCount} duplicates skipped)`,
    );

    return Promise.resolve();
  }
}
