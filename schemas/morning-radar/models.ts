import { z } from "zod";
import { RawNewsItemSchema } from "../../src/data/models.js";

// ============================================================
// Actor
// ============================================================

export const ActorSchema = z.enum([
  "Trump",
  "Musk",
  "Xi",
  "Putin",
  "Unknown",
]);
export type Actor = z.infer<typeof ActorSchema>;

// ============================================================
// Theme
// ============================================================

export const ThemeSchema = z.enum([
  "tariffs_china",
  "china_trade",
  "fed_rates_usd",
  "oil_middle_east",
  "crypto",
  "tesla_ev",
  "dogecoin",
  "ai_openai_xai",
  "taiwan_semiconductors",
  "sanctions_energy",
  "noise",
  "unknown",
]);
export type Theme = z.infer<typeof ThemeSchema>;

// ============================================================
// EventAction
// ============================================================

export const EventActionSchema = z.enum([
  "escalation",
  "deescalation",
  "confirmation",
  "denial",
  "threat",
  "formal_action",
  "rumor",
  "commentary",
  "noise",
]);
export type EventAction = z.infer<typeof EventActionSchema>;

// ============================================================
// EventClassification
// ============================================================

export const EventClassificationSchema = z.object({
  newsId: z.string().min(1),
  actor: ActorSchema,
  theme: ThemeSchema,
  action: EventActionSchema,
  summary: z.string().min(1),
  eventStrength: z.number().int().min(1).max(5),
  novelty: z.number().int().min(1).max(5),
  concreteness: z.number().int().min(1).max(5),
  sourceQuality: z.number().int().min(1).max(5),
  isScheduled: z.boolean(),
  isMarketRelevant: z.boolean(),
  reason: z.string().min(1),
});
export type EventClassification = z.infer<typeof EventClassificationSchema>;

// ============================================================
// AssetClass
// ============================================================

export const AssetClassSchema = z.enum([
  "equity_index",
  "sector_etf",
  "commodity",
  "fx",
  "crypto",
  "bond_yield",
  "volatility",
]);
export type AssetClass = z.infer<typeof AssetClassSchema>;

// ============================================================
// AssetImpact
// ============================================================

export const ExpectedDirectionSchema = z.enum([
  "up",
  "down",
  "mixed",
  "risk_on",
  "risk_off",
  "unknown",
]);
export type ExpectedDirection = z.infer<typeof ExpectedDirectionSchema>;

export const HorizonSchema = z.enum(["minutes", "hours", "days", "weeks"]);
export type Horizon = z.infer<typeof HorizonSchema>;

export const AssetImpactSchema = z.object({
  asset: z.string().min(1),
  assetClass: AssetClassSchema,
  expectedDirection: ExpectedDirectionSchema,
  confidence: z.number().int().min(1).max(5),
  horizon: HorizonSchema,
  reason: z.string().min(1),
});
export type AssetImpact = z.infer<typeof AssetImpactSchema>;

// ============================================================
// ImpactRule
// ============================================================

export const ImpactRuleSchema = z.object({
  id: z.string().min(1),
  actor: ActorSchema,
  theme: ThemeSchema,
  action: EventActionSchema.optional(),
  minStrength: z.number().int().min(1).max(5).optional(),
  description: z.string().min(1),
  impacts: z.array(AssetImpactSchema).min(1),
});
export type ImpactRule = z.infer<typeof ImpactRuleSchema>;

// ============================================================
// RuleMatchType
// ============================================================

export const RuleMatchTypeSchema = z.enum([
  "exact",
  "actor_theme",
  "unmapped",
]);
export type RuleMatchType = z.infer<typeof RuleMatchTypeSchema>;

// ============================================================
// RadarSignal (pełny, z zagnieżdżonymi obiektami — dla sheets)
// ============================================================

export const RadarSignalSchema = z.object({
  id: z.string().min(1),
  rawNews: RawNewsItemSchema,
  classification: EventClassificationSchema,
  impacts: z.array(AssetImpactSchema),
  ruleMatchType: RuleMatchTypeSchema,
  matchedRuleId: z.string().optional(),
  reactionCheck: z.object({
    status: z.enum(["not_checked", "confirmed", "divergent", "already_priced", "weak_signal"]),
    notes: z.string(),
  }).optional(),
  createdAt: z.string().min(1),
});
export type RadarSignal = z.infer<typeof RadarSignalSchema>;

// ============================================================
// RadarSignalData (spłaszczony, z JSON.stringify — dla storage)
// ============================================================

export interface RadarSignalData {
  id: string;
  rawNewsId: string;
  classificationJson: string;
  impactsJson: string;
  ruleMatchType: string;
  matchedRuleId: string | null;
  createdAt: string;
}

// ============================================================
// MorningBriefRow
// ============================================================

export const MorningBriefRowSchema = z.object({
  date: z.string().min(1),
  rank: z.number().int().positive(),
  headline: z.string().min(1),
  actor: ActorSchema,
  theme: ThemeSchema,
  shortSummary: z.string().min(1),
  marketsToWatch: z.string().min(1),
  expectedReaction: z.string().min(1),
  whyItMatters: z.string().min(1),
  riskNote: z.string(),
  sourceUrl: z.string().url(),
});
export type MorningBriefRow = z.infer<typeof MorningBriefRowSchema>;