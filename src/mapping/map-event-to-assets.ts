import type {
  AssetImpact,
  EventClassification,
  ImpactRule,
  RuleMatchType,
} from "../data/models.js";

/**
 * Result of the rule engine mapping.
 */
export interface MappingResult {
  /** Asset impacts derived from matched rules. */
  impacts: AssetImpact[];
  /** How the match was resolved. */
  matchType: RuleMatchType;
  /** ID of the matched rule, if any. */
  matchedRuleId?: string;
}

/**
 * Map an EventClassification to asset impacts using a 3-level rule engine.
 *
 * Levels:
 *   1. Exact match — actor + theme + action (respects minStrength)
 *   2. Fallback — actor + theme (without action)
 *   3. Unmapped — empty impacts, matchType = 'unmapped'
 *
 * Impacts are sorted by confidence descending.
 */
export function mapEventToAssets(
  classification: EventClassification,
  rules: ImpactRule[],
): MappingResult {
  const { actor, theme, action, eventStrength } = classification;

  // Level 1: Exact match — actor + theme + action
  const exactMatches = rules.filter((rule) => {
    if (rule.actor !== actor) return false;
    if (rule.theme !== theme) return false;
    if (rule.action !== undefined && rule.action !== action) return false;
    // If rule has minStrength, check it
    if (rule.minStrength !== undefined && eventStrength < rule.minStrength) {
      return false;
    }
    return true;
  });

  if (exactMatches.length > 0) {
    // Merge impacts from all matching rules, sort by confidence desc
    const impacts = mergeImpacts(exactMatches);
    return {
      impacts,
      matchType: "exact",
      matchedRuleId: exactMatches[0].id,
    };
  }

  // Level 2: Fallback — actor + theme (without action)
  const fallbackMatches = rules.filter((rule) => {
    if (rule.actor !== actor) return false;
    if (rule.theme !== theme) return false;
    // Only match rules that don't specify an action (or match any action)
    // We want rules without action constraint, or we ignore action
    if (rule.minStrength !== undefined && eventStrength < rule.minStrength) {
      return false;
    }
    return true;
  });

  if (fallbackMatches.length > 0) {
    const impacts = mergeImpacts(fallbackMatches);
    return {
      impacts,
      matchType: "actor_theme",
      matchedRuleId: fallbackMatches[0].id,
    };
  }

  // Level 3: Unmapped
  return {
    impacts: [],
    matchType: "unmapped",
  };
}

/**
 * Merge impacts from multiple matching rules.
 * Deduplicates by asset name, keeping the higher confidence.
 * Sorts by confidence descending.
 */
function mergeImpacts(rules: ImpactRule[]): AssetImpact[] {
  const impactMap = new Map<string, AssetImpact>();

  for (const rule of rules) {
    for (const impact of rule.impacts) {
      const existing = impactMap.get(impact.asset);
      if (!existing || impact.confidence > existing.confidence) {
        impactMap.set(impact.asset, impact);
      }
    }
  }

  return Array.from(impactMap.values()).sort(
    (a, b) => b.confidence - a.confidence,
  );
}
