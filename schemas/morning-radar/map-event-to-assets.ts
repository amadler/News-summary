/**
 * Generic rule matching engine.
 *
 * Maps an input object to results using a 3-level rule matching:
 *   1. Exact match — all fields match
 *   2. Fallback — subset of fields match
 *   3. Unmapped — no match found
 */

export interface MatchResult<TResult> {
  results: TResult[];
  matchType: "exact" | "fallback" | "unmapped";
  matchedRuleId?: string;
}

/**
 * Match an input against a set of rules using the provided matcher and extractor.
 *
 * @param input - The input object to match
 * @param rules - Array of rules to match against
 * @param matcher - Function that returns true if the input matches a rule
 * @param extractor - Function that extracts results from a matched rule
 * @param fallbackMatcher - Optional fallback matcher (less strict)
 * @returns MatchResult with matched results
 */
export function matchRules<TInput, TRule, TResult>(
  input: TInput,
  rules: TRule[],
  matcher: (input: TInput, rule: TRule) => boolean,
  extractor: (rule: TRule) => TResult[],
  fallbackMatcher?: (input: TInput, rule: TRule) => boolean,
): MatchResult<TResult> {
  // Level 1: Exact match
  const exactMatches = rules.filter((rule) => matcher(input, rule));

  if (exactMatches.length > 0) {
    const results = exactMatches.flatMap(extractor);
    return {
      results,
      matchType: "exact",
      matchedRuleId: (exactMatches[0] as any).id,
    };
  }

  // Level 2: Fallback match
  if (fallbackMatcher) {
    const fallbackMatches = rules.filter((rule) => fallbackMatcher(input, rule));
    if (fallbackMatches.length > 0) {
      const results = fallbackMatches.flatMap(extractor);
      return {
        results,
        matchType: "fallback",
        matchedRuleId: (fallbackMatches[0] as any).id,
      };
    }
  }

  // Level 3: Unmapped
  return {
    results: [],
    matchType: "unmapped",
  };
}