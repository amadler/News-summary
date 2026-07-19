import { saveRadarSignal } from "../../storage/processed-news.repository.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 8: Save radar signals to SQLite.
 */
export class SaveSignalsStep implements PipelineStep {
  readonly name = "SaveSignals";

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("SaveSignals", "Saving radar signals to SQLite");

    for (const signal of state.signals) {
      saveRadarSignal(ctx.db, signal);
    }
    ctx.logger.info("SaveSignals", `Saved ${state.signals.length} radar signals to SQLite`);

    return Promise.resolve();
  }
}
