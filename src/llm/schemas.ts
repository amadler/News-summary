import { z } from "zod";
import type { RawNewsItem } from "../data/models.js";
import type { EventClassification } from "../../schemas/morning-radar/models.js";
import { EventClassificationSchema } from "../../schemas/morning-radar/models.js";

/**
 * Build the classification prompt for an LLM.
 * The prompt instructs the model to return a JSON object matching EventClassification.
 * It is deliberately short and does not give investment advice.
 */
export function buildClassificationPrompt(news: RawNewsItem): string {
  return `You are a news classifier for a market radar system. Classify the following news item.

Return a JSON object with these fields:
- "actor": one of "Trump", "Musk", "Xi", "Putin", "Unknown"
- "theme": one of "tariffs_china", "china_trade", "fed_rates_usd", "oil_middle_east", "crypto", "tesla_ev", "dogecoin", "ai_openai_xai", "taiwan_semiconductors", "sanctions_energy", "noise", "unknown"
- "action": one of "escalation", "deescalation", "confirmation", "denial", "threat", "formal_action", "rumor", "commentary", "noise"
- "summary": a one-sentence summary of the event (max 200 chars)
- "eventStrength": integer 1-5 (how significant is this event)
- "novelty": integer 1-5 (how surprising or new is this)
- "concreteness": integer 1-5 (how concrete vs vague is the information)
- "sourceQuality": integer 1-5 (how credible is the source)
- "isScheduled": boolean (true if this is a scheduled/expected event)
- "isMarketRelevant": boolean (true if this could plausibly move markets)
- "reason": a short explanation of your classification (max 150 chars)

Rules:
- Do NOT give investment advice.
- Be conservative — if unsure, use "Unknown" / "unknown" / "noise".
- Only mark isMarketRelevant=true if the event is clearly material.

News title: ${news.title}
News snippet: ${news.snippet ?? "(no snippet)"}
Source: ${news.source}
Published: ${news.publishedAt}`;
}

/**
 * Zod schema for the raw LLM response (before mapping to EventClassification).
 * This is more lenient than EventClassificationSchema — it allows strings
 * for numeric fields so we can coerce them.
 */
const LlmRawResponseSchema = z.object({
  actor: z.string().min(1),
  theme: z.string().min(1),
  action: z.string().min(1),
  summary: z.string().min(1),
  eventStrength: z.union([z.number(), z.string()]),
  novelty: z.union([z.number(), z.string()]),
  concreteness: z.union([z.number(), z.string()]),
  sourceQuality: z.union([z.number(), z.string()]),
  isScheduled: z.boolean(),
  isMarketRelevant: z.boolean(),
  reason: z.string().min(1),
});

/**
 * Strip markdown code block fences (```json ... ```) from an LLM response.
 * Also handles ``` with no language tag, and leading/trailing whitespace.
 */
function stripMarkdownFence(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*\n?/i, "")   // opening ```json or ``` (with optional newline)
    .replace(/\n?```\s*$/m, "")             // closing ``` (with optional newline)
    .trim();
}

/**
 * Attempt to extract a JSON object from a raw string that may contain
 * markdown fences, leading/trailing text, etc.
 */
function extractJson(raw: string): string {
  // Try to find a JSON object { ... } in the string
  const braceStart = raw.indexOf("{");
  const braceEnd = raw.lastIndexOf("}");
  if (braceStart !== -1 && braceEnd !== -1 && braceEnd > braceStart) {
    return raw.slice(braceStart, braceEnd + 1);
  }
  return raw;
}

/**
 * Parse and validate the raw LLM response string into an EventClassification.
 * Throws a descriptive error if parsing or validation fails.
 */
export function parseClassificationResponse(
  raw: string,
  newsId: string,
): EventClassification {
  // Step 1: Strip markdown code fences
  const cleaned = stripMarkdownFence(raw);

  // Step 2: Extract JSON object from the cleaned string
  const jsonStr = extractJson(cleaned);

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error(
      `[LLM] Failed to parse JSON response for news ${newsId}: ${raw.slice(0, 200)}`,
    );
  }

  // First pass: lenient parse to coerce numeric fields
  const result = LlmRawResponseSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(
      `[LLM] Invalid response structure for news ${newsId}: ${issues}`,
    );
  }

  const rawData = result.data;

  // Coerce numeric fields
  const coerced = {
    ...rawData,
    eventStrength: Number(rawData.eventStrength),
    novelty: Number(rawData.novelty),
    concreteness: Number(rawData.concreteness),
    sourceQuality: Number(rawData.sourceQuality),
  };

  // Second pass: strict validation against EventClassificationSchema
  const validated = EventClassificationSchema.safeParse({
    ...coerced,
    newsId,
  });

  if (!validated.success) {
    const issues = validated.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(
      `[LLM] Classification validation failed for news ${newsId}: ${issues}`,
    );
  }

  return validated.data;
}
