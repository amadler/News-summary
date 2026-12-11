import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import type { SchemaDefinition } from "../../src/core/schema.types.js";
import type { RawNewsItem } from "../../src/data/models.js";
import { GoogleNewsRssFetcher } from "../../src/fetchers/google-news-rss.fetcher.js";
import { matchRules } from "./map-event-to-assets.js";
import { impactRules } from "./impact-rules.js";
import type { EventClassification, AssetImpact, RadarSignalData } from "./models.js";

// ── LLM Output Schema ─────────────────────────────────────

const MorningRadarLLMOutputSchema = z.object({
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

type MorningRadarLLMOutput = z.infer<typeof MorningRadarLLMOutputSchema>;

// ── Schema Definition ─────────────────────────────────────

const morningRadarSchema: SchemaDefinition<MorningRadarLLMOutput, RadarSignalData> = {
  name: "morning-radar",
  description: "Financial news aggregation and market impact analysis (Trump, Musk, tariffs, etc.)",

  // ── Phase 1: Fetch ──────────────────────────────────────
  fetchers: [
    new GoogleNewsRssFetcher(),
  ],

  // ── Phase 2: Filter & Score ─────────────────────────────
  keywords: [
    "Trump", "Musk", "Xi", "Putin",
    "tariff", "China", "Fed", "dollar",
    "oil", "Iran", "crypto", "Tesla",
    "Dogecoin", "OpenAI", "xAI", "AI",
  ],

  scorer: (item: RawNewsItem): number => {
    let score = 0;
    const text = `${item.title} ${item.snippet ?? ""}`.toLowerCase();

    if (text.includes("trump")) score += 10;
    if (text.includes("musk")) score += 8;
    if (text.includes("xi")) score += 6;
    if (text.includes("putin")) score += 6;
    if (text.includes("tariff")) score += 5;
    if (text.includes("china")) score += 3;
    if (text.includes("fed")) score += 5;
    if (text.includes("oil")) score += 4;
    if (text.includes("crypto")) score += 4;
    if (text.includes("tesla")) score += 3;
    if (item.source === "gdelt") score += 2;
    if (item.source === "google_news_rss") score += 1;

    return score;
  },

  // ── Phase 3: LLM Extraction ─────────────────────────────
  llm: {
    outputSchema: MorningRadarLLMOutputSchema,

    buildUserPrompt: (news: RawNewsItem): string => {
      return `Classify the following news item.

Return a JSON object with these fields:
- "actor": one of "Trump", "Musk", "Xi", "Putin", "Unknown"
- "theme": one of "tariffs_china", "china_trade", "fed_rates_usd", "oil_middle_east", "crypto", "tesla_ev", "dogecoin", "ai_openai_xai", "taiwan_semiconductors", "sanctions_energy", "noise", "unknown"
- "action": one of "escalation", "deescalation", "confirmation", "denial", "threat", "formal_action", "rumor", "commentary", "noise"
- "summary": a one-sentence summary of the event (max 200 chars)
- "eventStrength": integer 1-5
- "novelty": integer 1-5
- "concreteness": integer 1-5
- "sourceQuality": integer 1-5
- "isScheduled": boolean
- "isMarketRelevant": boolean
- "reason": short explanation (max 150 chars)

News title: ${news.title}
News snippet: ${news.snippet ?? "(no snippet)"}
Source: ${news.source}
Published: ${news.publishedAt}`;
    },
  },

  // ── Phase 3b: Transform — używa generycznego matchRules ──
  transform: (data: MorningRadarLLMOutput, original: RawNewsItem): RadarSignalData => {
    const classification: EventClassification = {
      newsId: original.id,
      actor: data.actor as any,
      theme: data.theme as any,
      action: data.action as any,
      summary: data.summary,
      eventStrength: Number(data.eventStrength),
      novelty: Number(data.novelty),
      concreteness: Number(data.concreteness),
      sourceQuality: Number(data.sourceQuality),
      isScheduled: data.isScheduled,
      isMarketRelevant: data.isMarketRelevant,
      reason: data.reason,
    };

    // Używa generycznego matchRules zamiast starego mapEventToAssets
    const { results: impacts, matchType, matchedRuleId } = matchRules(
      classification,
      impactRules,
      // Exact matcher: actor + theme + action
      (input: EventClassification, rule: typeof impactRules[number]) =>
        rule.actor === input.actor &&
        rule.theme === input.theme &&
        (rule.action === undefined || rule.action === input.action) &&
        (rule.minStrength === undefined || input.eventStrength >= rule.minStrength),
      // Extractor: zwraca impacts z reguły
      (rule: typeof impactRules[number]) => rule.impacts,
      // Fallback matcher: tylko actor + theme (bez akcji)
      (input: EventClassification, rule: typeof impactRules[number]) =>
        rule.actor === input.actor &&
        rule.theme === input.theme &&
        (rule.minStrength === undefined || input.eventStrength >= rule.minStrength),
    );

    return {
      id: uuidv4(),
      rawNewsId: original.id,
      classificationJson: JSON.stringify(classification),
      impactsJson: JSON.stringify(impacts),
      ruleMatchType: matchType,
      matchedRuleId: matchedRuleId ?? null,
      createdAt: new Date().toISOString(),
    };
  },

  // ── Phase 4 + 5: Storage + Output — ręczne (transform zmienia kształt) ──
  storage: {
    createTableSQL: `
      CREATE TABLE IF NOT EXISTS radar_signals (
        id TEXT PRIMARY KEY,
        raw_news_id TEXT NOT NULL,
        classification_json TEXT NOT NULL,
        impacts_json TEXT,
        rule_match_type TEXT,
        matched_rule_id TEXT,
        signal_score REAL,
        created_at TEXT NOT NULL
      );
    `,
    createIndexesSQL: `
      CREATE INDEX IF NOT EXISTS idx_radar_signals_created ON radar_signals(created_at);
    `,
    insertSQL: `
      INSERT INTO radar_signals (id, raw_news_id, classification_json, impacts_json, rule_match_type, matched_rule_id, signal_score, created_at)
      VALUES (@id, @rawNewsId, @classificationJson, @impactsJson, @ruleMatchType, @matchedRuleId, NULL, @createdAt)
    `,
    mapToRow: (item: RadarSignalData): Record<string, unknown> => ({
      id: item.id,
      rawNewsId: item.rawNewsId,
      classificationJson: item.classificationJson,
      impactsJson: item.impactsJson,
      ruleMatchType: item.ruleMatchType,
      matchedRuleId: item.matchedRuleId,
      createdAt: item.createdAt,
    }),
  },

  output: {
    sheetTabName: "Events",
    sheetsColumns: [
      "Date", "Actor", "Theme", "Action", "Summary",
      "Strength", "Novelty", "Concreteness", "Source Quality",
      "Scheduled", "Market Relevant", "Reason", "Source URL",
    ],
    mapToRow: (item: RadarSignalData): (string | number | boolean)[] => {
      const classification = JSON.parse(item.classificationJson);
      return [
        item.createdAt,
        classification.actor,
        classification.theme,
        classification.action,
        classification.summary,
        classification.eventStrength,
        classification.novelty,
        classification.concreteness,
        classification.sourceQuality,
        classification.isScheduled ? "Yes" : "No",
        classification.isMarketRelevant ? "Yes" : "No",
        classification.reason,
        "",
      ];
    },
  },
};

export default morningRadarSchema;