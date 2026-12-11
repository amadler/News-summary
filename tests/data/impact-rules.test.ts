import { describe, it, expect } from "vitest";
import { impactRules } from "../../schemas/morning-radar/impact-rules.js";
import type { ImpactRule, Actor, Theme } from "../../schemas/morning-radar/models.js";

describe("impactRules", () => {
  it("should have at least one rule", () => {
    expect(impactRules.length).toBeGreaterThan(0);
  });

  it("should have unique rule IDs", () => {
    const ids = impactRules.map((r) => r.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  it("should have at least one impact per rule", () => {
    for (const rule of impactRules) {
      expect(rule.impacts.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("should have valid actor values", () => {
    const validActors: Actor[] = ["Trump", "Musk", "Xi", "Putin", "Unknown"];
    for (const rule of impactRules) {
      expect(validActors).toContain(rule.actor);
    }
  });

  it("should have valid theme values", () => {
    const validThemes: Theme[] = [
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
    for (const rule of impactRules) {
      expect(validThemes).toContain(rule.theme);
    }
  });

  it("should have valid minStrength values (1-5) or be undefined", () => {
    for (const rule of impactRules) {
      if (rule.minStrength !== undefined) {
        expect(rule.minStrength).toBeGreaterThanOrEqual(1);
        expect(rule.minStrength).toBeLessThanOrEqual(5);
      }
    }
  });

  it("should have valid confidence values (1-5) for all impacts", () => {
    for (const rule of impactRules) {
      for (const impact of rule.impacts) {
        expect(impact.confidence).toBeGreaterThanOrEqual(1);
        expect(impact.confidence).toBeLessThanOrEqual(5);
      }
    }
  });

  it("should have valid horizon values for all impacts", () => {
    const validHorizons = ["minutes", "hours", "days", "weeks"];
    for (const rule of impactRules) {
      for (const impact of rule.impacts) {
        expect(validHorizons).toContain(impact.horizon);
      }
    }
  });

  it("should have valid expectedDirection values for all impacts", () => {
    const validDirections = [
      "up",
      "down",
      "mixed",
      "risk_on",
      "risk_off",
      "unknown",
    ];
    for (const rule of impactRules) {
      for (const impact of rule.impacts) {
        expect(validDirections).toContain(impact.expectedDirection);
      }
    }
  });

  it("should have a description for every rule", () => {
    for (const rule of impactRules) {
      expect(rule.description.length).toBeGreaterThan(0);
    }
  });

  it("should have a reason for every impact", () => {
    for (const rule of impactRules) {
      for (const impact of rule.impacts) {
        expect(impact.reason.length).toBeGreaterThan(0);
      }
    }
  });

  it("should have IDs that match the naming convention: actor_theme_action", () => {
    for (const rule of impactRules) {
      // IDs should use snake_case and describe the rule
      expect(rule.id).toMatch(/^[a-z_]+$/);
      expect(rule.id.length).toBeGreaterThan(5);
    }
  });

  it("should have asset names that are non-empty strings", () => {
    for (const rule of impactRules) {
      for (const impact of rule.impacts) {
        expect(impact.asset.length).toBeGreaterThan(0);
        expect(typeof impact.asset).toBe("string");
      }
    }
  });

  it("should have unique asset names per rule (no duplicates within a rule)", () => {
    for (const rule of impactRules) {
      const assets = rule.impacts.map((i) => i.asset);
      const uniqueAssets = new Set(assets);
      expect(uniqueAssets.size).toBe(assets.length);
    }
  });
});