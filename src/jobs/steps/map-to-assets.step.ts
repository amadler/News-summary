import { v4 as uuidv4 } from "uuid";
import { mapEventToAssets } from "../../mapping/map-event-to-assets.js";
import { impactRules } from "../../data/impact-rules.js";
import type { PipelineStep, PipelineContext, PipelineState } from "../pipeline.types.js";

/**
 * Step 7: Map classified events to asset impacts using the 3-level rule engine.
 * Produces RadarSignal[] from EventClassification[] + scoredNews (paired by index).
 */
export class MapToAssetsStep implements PipelineStep {
  readonly name = "MapToAssets";

  execute(ctx: PipelineContext, state: PipelineState): Promise<void> {
    ctx.logger.info("MapToAssets", "Mapping events to assets");

    const signals = state.classifications.map((classification, index) => {
      const mapping = mapEventToAssets(classification, impactRules);
      return {
        id: uuidv4(),
        rawNews: state.scoredNews[index],
        classification,
        impacts: mapping.impacts,
        ruleMatchType: mapping.matchType,
        matchedRuleId: mapping.matchedRuleId,
        createdAt: new Date().toISOString(),
      };
    });

    const mapped = signals.filter((s) => s.ruleMatchType !== "unmapped").length;
    const unmapped = signals.length - mapped;
    ctx.logger.info("MapToAssets", `Mapped ${signals.length} signals (${mapped} mapped, ${unmapped} unmapped)`);

    state.signals = signals;
    return Promise.resolve();
  }
}
