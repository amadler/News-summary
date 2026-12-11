import { describe, it, expect } from "vitest";
import { RawNewsItemSchema, ProcessingStatusSchema } from "../../src/data/models.js";
import {
  EventClassificationSchema,
  AssetImpactSchema,
  ImpactRuleSchema,
  ActorSchema,
  ThemeSchema,
  EventActionSchema,
  AssetClassSchema,
  ExpectedDirectionSchema,
  HorizonSchema,
  RuleMatchTypeSchema,
  MorningBriefRowSchema,
  RadarSignalSchema,
} from "../../schemas/morning-radar/models.js";

describe("ActorSchema", () => {
  it("should accept valid actors", () => {
    const validActors = ["Trump", "Musk", "Xi", "Putin", "Unknown"];
    for (const actor of validActors) {
      expect(ActorSchema.parse(actor)).toBe(actor);
    }
  });

  it("should reject invalid actors", () => {
    const invalidActors = ["Biden", "Zelensky", "", "trump"];
    for (const actor of invalidActors) {
      expect(() => ActorSchema.parse(actor)).toThrow();
    }
  });
});

describe("ThemeSchema", () => {
  it("should accept valid themes", () => {
    const validThemes = [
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
    ];
    for (const theme of validThemes) {
      expect(ThemeSchema.parse(theme)).toBe(theme);
    }
  });

  it("should reject invalid themes", () => {
    expect(() => ThemeSchema.parse("invalid_theme")).toThrow();
    expect(() => ThemeSchema.parse("")).toThrow();
  });
});

describe("EventActionSchema", () => {
  it("should accept valid actions", () => {
    const validActions = [
      "escalation",
      "deescalation",
      "confirmation",
      "denial",
      "threat",
      "formal_action",
      "rumor",
      "commentary",
      "noise",
    ];
    for (const action of validActions) {
      expect(EventActionSchema.parse(action)).toBe(action);
    }
  });

  it("should reject invalid actions", () => {
    expect(() => EventActionSchema.parse("invalid")).toThrow();
    expect(() => EventActionSchema.parse("")).toThrow();
  });
});

describe("AssetClassSchema", () => {
  it("should accept valid asset classes", () => {
    const validClasses = [
      "equity_index",
      "sector_etf",
      "commodity",
      "fx",
      "crypto",
      "bond_yield",
      "volatility",
    ];
    for (const ac of validClasses) {
      expect(AssetClassSchema.parse(ac)).toBe(ac);
    }
  });

  it("should reject invalid asset classes", () => {
    expect(() => AssetClassSchema.parse("stock")).toThrow();
  });
});

describe("ExpectedDirectionSchema", () => {
  it("should accept valid directions", () => {
    const valid = ["up", "down", "mixed", "risk_on", "risk_off", "unknown"];
    for (const d of valid) {
      expect(ExpectedDirectionSchema.parse(d)).toBe(d);
    }
  });
});

describe("HorizonSchema", () => {
  it("should accept valid horizons", () => {
    const valid = ["minutes", "hours", "days", "weeks"];
    for (const h of valid) {
      expect(HorizonSchema.parse(h)).toBe(h);
    }
  });

  it("should reject invalid horizons", () => {
    expect(() => HorizonSchema.parse("months")).toThrow();
  });
});

describe("RuleMatchTypeSchema", () => {
  it("should accept valid match types", () => {
    const valid = ["exact", "actor_theme", "unmapped"];
    for (const mt of valid) {
      expect(RuleMatchTypeSchema.parse(mt)).toBe(mt);
    }
  });
});

describe("ProcessingStatusSchema", () => {
  it("should accept valid statuses", () => {
    const valid = ["pending", "scored", "classified", "mapped", "error"];
    for (const s of valid) {
      expect(ProcessingStatusSchema.parse(s)).toBe(s);
    }
  });
});

describe("RawNewsItemSchema", () => {
  const validItem = {
    id: "123e4567-e89b-12d3-a456-426614174000",
    source: "gdelt",
    title: "Trump announces new tariffs",
    url: "https://example.com/news",
    publishedAt: "2026-07-15T12:00:00Z",
    snippet: "President Trump announced new tariffs on China imports",
    query: "Trump tariff",
    fetchedAt: "2026-07-15T12:00:00Z",
  };

  it("should accept valid raw news item", () => {
    const result = RawNewsItemSchema.parse(validItem);
    expect(result.title).toBe("Trump announces new tariffs");
  });

  it("should accept item without snippet", () => {
    const { snippet, ...withoutSnippet } = validItem;
    const result = RawNewsItemSchema.parse(withoutSnippet);
    expect(result.snippet).toBeUndefined();
  });

  it("should reject item with missing id", () => {
    const { id, ...withoutId } = validItem;
    expect(() => RawNewsItemSchema.parse(withoutId)).toThrow();
  });

  it("should reject item with invalid url", () => {
    const invalid = { ...validItem, url: "not-a-url" };
    expect(() => RawNewsItemSchema.parse(invalid)).toThrow();
  });

  it("should reject item with empty title", () => {
    const invalid = { ...validItem, title: "" };
    expect(() => RawNewsItemSchema.parse(invalid)).toThrow();
  });
});

describe("AssetImpactSchema", () => {
  const validImpact = {
    asset: "SPY",
    assetClass: "equity_index",
    expectedDirection: "down",
    confidence: 3,
    horizon: "hours",
    reason: "Trade-war escalation can pressure broad US risk sentiment",
  };

  it("should accept valid asset impact", () => {
    const result = AssetImpactSchema.parse(validImpact);
    expect(result.asset).toBe("SPY");
  });

  it("should reject confidence out of range", () => {
    expect(() =>
      AssetImpactSchema.parse({ ...validImpact, confidence: 0 }),
    ).toThrow();
    expect(() =>
      AssetImpactSchema.parse({ ...validImpact, confidence: 6 }),
    ).toThrow();
  });

  it("should reject invalid asset class", () => {
    expect(() =>
      AssetImpactSchema.parse({ ...validImpact, assetClass: "stock" }),
    ).toThrow();
  });
});

describe("EventClassificationSchema", () => {
  const validClassification = {
    newsId: "123e4567-e89b-12d3-a456-426614174000",
    actor: "Trump",
    theme: "tariffs_china",
    action: "escalation",
    summary: "Trump escalates trade war with new tariffs",
    eventStrength: 4,
    novelty: 3,
    concreteness: 4,
    sourceQuality: 3,
    isScheduled: false,
    isMarketRelevant: true,
    reason: "Clear escalation of trade policy",
  };

  it("should accept valid classification", () => {
    const result = EventClassificationSchema.parse(validClassification);
    expect(result.actor).toBe("Trump");
  });

  it("should reject invalid actor", () => {
    expect(() =>
      EventClassificationSchema.parse({ ...validClassification, actor: "Biden" }),
    ).toThrow();
  });

  it("should reject invalid theme", () => {
    expect(() =>
      EventClassificationSchema.parse({ ...validClassification, theme: "stocks" }),
    ).toThrow();
  });

  it("should reject missing newsId", () => {
    const { newsId, ...withoutNewsId } = validClassification;
    expect(() => EventClassificationSchema.parse(withoutNewsId)).toThrow();
  });
});

describe("RadarSignalSchema", () => {
  const validSignal = {
    id: "sig-001",
    rawNews: {
      id: "123e4567-e89b-12d3-a456-426614174000",
      source: "gdelt",
      title: "Trump announces new tariffs",
      url: "https://example.com/news",
      publishedAt: "2026-07-15T12:00:00Z",
      query: "Trump tariff",
      fetchedAt: "2026-07-15T12:00:00Z",
    },
    classification: {
      newsId: "123e4567-e89b-12d3-a456-426614174000",
      actor: "Trump",
      theme: "tariffs_china",
      action: "escalation",
      summary: "Trump escalates trade war",
      eventStrength: 4,
      novelty: 3,
      concreteness: 4,
      sourceQuality: 3,
      isScheduled: false,
      isMarketRelevant: true,
      reason: "Clear escalation",
    },
    impacts: [
      {
        asset: "SPY",
        assetClass: "equity_index",
        expectedDirection: "down",
        confidence: 3,
        horizon: "hours",
        reason: "Trade-war escalation",
      },
    ],
    ruleMatchType: "exact",
    matchedRuleId: "trump_tariffs_china_escalation",
    createdAt: "2026-07-15T12:00:00Z",
  };

  it("should accept valid radar signal", () => {
    const result = RadarSignalSchema.parse(validSignal);
    expect(result.id).toBe("sig-001");
  });

  it("should accept signal without matchedRuleId", () => {
    const { matchedRuleId, ...withoutRule } = validSignal;
    const result = RadarSignalSchema.parse(withoutRule);
    expect(result.matchedRuleId).toBeUndefined();
  });

  it("should reject invalid ruleMatchType", () => {
    expect(() =>
      RadarSignalSchema.parse({ ...validSignal, ruleMatchType: "invalid" }),
    ).toThrow();
  });
});

describe("MorningBriefRowSchema", () => {
  const validRow = {
    date: "2026-07-15T12:00:00Z",
    rank: 1,
    headline: "Trump announces new tariffs",
    actor: "Trump",
    theme: "tariffs_china",
    shortSummary: "Trump escalates trade war",
    marketsToWatch: "SPY, QQQ, SMH",
    expectedReaction: "SPY: down (3/5)",
    whyItMatters: "Trade-war escalation",
    riskNote: "",
    sourceUrl: "https://example.com/news",
  };

  it("should accept valid morning brief row", () => {
    const result = MorningBriefRowSchema.parse(validRow);
    expect(result.rank).toBe(1);
  });

  it("should reject missing required fields", () => {
    const { headline, ...withoutHeadline } = validRow;
    expect(() => MorningBriefRowSchema.parse(withoutHeadline)).toThrow();
  });

  it("should reject invalid actor", () => {
    expect(() =>
      MorningBriefRowSchema.parse({ ...validRow, actor: "Biden" }),
    ).toThrow();
  });
});