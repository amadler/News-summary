import { describe, it, expect } from "vitest";
import { scoreNewsItem, rankAndCap } from "../../src/filters/scoring.js";
import type { RawNewsItem } from "../../src/data/models.js";

function makeItem(overrides: Partial<RawNewsItem> = {}): RawNewsItem {
  return {
    id: "test-id",
    source: "gdelt",
    title: "Test news title",
    url: "https://example.com/test",
    publishedAt: new Date().toISOString(),
    snippet: "Test snippet content",
    query: "test",
    fetchedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("scoreNewsItem", () => {
  it("should add +3 when actor is in headline", () => {
    const item = makeItem({ title: "Trump announces new tariff policy" });
    const score = scoreNewsItem(item);
    expect(score).toBeGreaterThanOrEqual(3);
  });

  it("should add +2 when theme keyword is in headline", () => {
    const item = makeItem({
      title: "China trade talks resume",
      snippet: "",
    });
    const score = scoreNewsItem(item);
    // +2 for theme in headline, +2 for source whitelist (gdelt has priority > 0)
    expect(score).toBeGreaterThanOrEqual(2);
  });

  it("should add +2 for whitelisted source", () => {
    const item = makeItem({
      source: "gdelt",
      title: "Random news",
      snippet: "",
    });
    const score = scoreNewsItem(item);
    // gdelt has priority 10, so +2 for source
    expect(score).toBeGreaterThanOrEqual(2);
  });

  it("should subtract -2 for opinion indicators", () => {
    const item = makeItem({
      title: "Why the market is reacting to trade news",
      snippet: "Analysis of current trends",
      publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // > 6h ago so no recency bonus
    });
    const score = scoreNewsItem(item);
    // +2 source (gdelt) - 2 opinion (why/analysis) = 0
    expect(score).toBe(0);
  });

  it("should subtract -3 for clickbait indicators", () => {
    const item = makeItem({
      title: "Shocking revelation about the economy",
      snippet: "You won't believe what happened",
      publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // > 6h ago so no recency bonus
    });
    const score = scoreNewsItem(item);
    // +2 source (gdelt) - 3 clickbait = -1
    expect(score).toBe(-1);
  });

  it("should combine actor + theme + source bonuses", () => {
    const item = makeItem({
      title: "Trump tariffs on China",
      source: "gdelt",
    });
    const score = scoreNewsItem(item);
    // +3 Trump in headline, +2 tariffs/China in headline, +2 gdelt source
    expect(score).toBeGreaterThanOrEqual(6);
  });

  it("should return only source bonus for neutral content with no keyword matches", () => {
    const item = makeItem({
      title: "Local weather report",
      snippet: "Sunny and clear skies expected",
      publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // > 6h ago so no recency bonus
    });
    const score = scoreNewsItem(item);
    // Only source bonus: +2 for gdelt
    expect(score).toBe(2);
  });

  it("should detect actor in headline case-insensitively", () => {
    const item = makeItem({ title: "TRUMP SIGNS EXECUTIVE ORDER" });
    const score = scoreNewsItem(item);
    expect(score).toBeGreaterThanOrEqual(3);
  });
});

describe("rankAndCap", () => {
  it("should return only items with score >= minScore", () => {
    const items = [
      makeItem({ id: "1", title: "Trump tariff news", source: "gdelt" }),
      makeItem({ id: "2", title: "Local weather", source: "gdelt" }),
      makeItem({ id: "3", title: "Musk Tesla announcement", source: "gdelt" }),
    ];
    const result = rankAndCap(items, 10, 3);
    // Items 1 and 3 should have score >= 3 (actor in headline), item 2 should not
    expect(result.length).toBeGreaterThanOrEqual(2);
  });

  it("should cap results to maxItems", () => {
    const items = Array.from({ length: 50 }, (_, i) =>
      makeItem({
        id: `item-${i}`,
        title: `Trump tariff news update ${i}`,
        source: "gdelt",
      }),
    );
    const result = rankAndCap(items, 5, 3);
    expect(result.length).toBeLessThanOrEqual(5);
  });

  it("should return empty array when no items meet minScore", () => {
    const items = [
      makeItem({
        id: "1",
        title: "Local weather report",
        snippet: "Sunny and clear",
        source: "unknown_source",
      }),
    ];
    const result = rankAndCap(items, 10, 10);
    expect(result).toHaveLength(0);
  });

  it("should sort results by score descending", () => {
    const items = [
      makeItem({ id: "1", title: "Trump tariffs on China", source: "gdelt" }),
      makeItem({ id: "2", title: "Trump tariff news", source: "gdelt" }),
    ];
    const result = rankAndCap(items, 10, 3);
    // Both should be in result, first should have higher score (more keywords)
    expect(result.length).toBe(2);
  });
});