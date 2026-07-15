import { describe, it, expect } from "vitest";
import { filterByKeywords } from "../../src/filters/keyword-filter.js";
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

describe("filterByKeywords", () => {
  it("should return items containing an actor keyword in title", () => {
    const items = [makeItem({ title: "Trump announces new tariff policy" })];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(1);
  });

  it("should return items containing an actor keyword in snippet", () => {
    const items = [makeItem({
      title: "Breaking news update",
      snippet: "Musk announced new Tesla model today",
    })];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(1);
  });

  it("should return items containing a theme keyword in title", () => {
    const items = [makeItem({ title: "China trade deal negotiations resume" })];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(1);
  });

  it("should return items containing a theme keyword in snippet", () => {
    const items = [makeItem({
      title: "Market update",
      snippet: "Oil prices surge amid Middle East tensions",
    })];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(1);
  });

  it("should filter out items with no matching keywords", () => {
    const items = [makeItem({
      title: "Weather forecast for the weekend",
      snippet: "Sunny skies expected across the country",
    })];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(0);
  });

  it("should return multiple matching items", () => {
    const items = [
      makeItem({ id: "1", title: "Trump tariff impact on markets" }),
      makeItem({ id: "2", title: "Musk Tesla earnings report" }),
      makeItem({ id: "3", title: "Local weather update" }),
    ];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.id)).toEqual(["1", "2"]);
  });

  it("should handle empty input array", () => {
    const result = filterByKeywords([]);
    expect(result).toHaveLength(0);
  });

  it("should be case-insensitive", () => {
    const items = [makeItem({ title: "trump announces new policy" })];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(1);
  });

  it("should match keywords in snippet when title has none", () => {
    const items = [makeItem({
      title: "Breaking: Major announcement",
      snippet: "The Fed is expected to cut rates",
    })];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(1);
  });

  it("should not match when no snippet is present and title has no keywords", () => {
    const items = [makeItem({
      title: "Local community event this weekend",
      snippet: undefined,
    })];
    const result = filterByKeywords(items);
    expect(result).toHaveLength(0);
  });
});