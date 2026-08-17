import type { FetcherConfig } from "../../fetchers/types.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../../jobs/pipeline.types.js";

/**
 * Step 1: Fetch news from all configured sources.
 * Uses Promise.allSettled so one failing source doesn't block others.
 *
 * Accepts an optional FetcherConfig that is passed to each fetcher.
 * If not provided, defaults to { query: "" }.
 */
export class FetchNewsStep implements PipelineStep {
  readonly name = "FetchNews";
  private readonly defaultConfig: FetcherConfig;

  constructor(config?: Partial<FetcherConfig>) {
    this.defaultConfig = {
      query: config?.query ?? "",
      filters: config?.filters,
      maxItems: config?.maxItems,
    };
  }

  async execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("FetchNews", "Fetching news from sources");

    const results = await Promise.allSettled(
      ctx.fetchers.map((f) => f.fetch(this.defaultConfig)),
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        state.allNews.push(...result.value);
      } else {
        const reason = result.reason instanceof Error
          ? result.reason.message
          : String(result.reason);
        ctx.errors.push(`Fetch error: ${reason}`);
        ctx.logger.error("FetchNews", `Fetcher error: ${reason}`);
      }
    }

    ctx.logger.info("FetchNews", `Fetched ${state.allNews.length} total news items`);
  }
}
