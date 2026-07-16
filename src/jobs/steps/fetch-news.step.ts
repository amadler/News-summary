import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 1: Fetch news from all configured sources.
 * Uses Promise.allSettled so one failing source doesn't block others.
 */
export class FetchNewsStep implements PipelineStep {
  readonly name = "FetchNews";

  async execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    console.log("📡 Step 1/9: Fetching news from sources...");

    const results = await Promise.allSettled(
      ctx.fetchers.map((f) => f.fetch("")),
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        state.allNews.push(...result.value);
      } else {
        const reason = result.reason instanceof Error
          ? result.reason.message
          : String(result.reason);
        ctx.errors.push(`Fetch error: ${reason}`);
        console.error(`  ❌ Fetcher error: ${reason}`);
      }
    }

    console.log(`  ✅ Fetched ${state.allNews.length} total news items`);
  }
}
