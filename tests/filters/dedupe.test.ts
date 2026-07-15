import { describe, it, expect } from "vitest";
import { deduplicate } from "../../src/filters/dedupe.js";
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

describe("deduplicate", () => {
  it("should remove exact duplicate URLs", () => {
    const items = [
      makeItem({ id: "1", url: "https://example.com/news1", title: "Trump tariff news" }),
      makeItem({ id: "2", url: "https://example.com/news1", title: "Trump tariff news" }),
      makeItem({ id: "3", url: "https://example.com/news2", title: "Musk Tesla announcement" }),
    ];
    const result = deduplicate(items);
    expect(result).toHaveLength(2);
  });

  it("should keep the higher-priority source for similar headlines", () => {
    const items = [
      makeItem({
        id: "1",
        source: "google_news_rss",
        url: "https://source-a.com/news",
        title: "Trump Announces New Tariffs on China",
      }),
      makeItem({
        id: "2",
        source: "gdelt",
        url: "https://source-b.com/news",
        title: "Trump Announces New Tariffs on China",
      }),
    ];
    const result = deduplicate(items);
    expect(result).toHaveLength(1);
    // gdelt has higher priority (10) than google_news_rss (5)
    expect(result[0].source).toBe("gdelt");
  });

  it("should keep unique headlines", () => {
    const items = [
      makeItem({
        id: "1",
        title: "Trump announces new tariff policy",
        url: "https://example.com/1",
      }),
      makeItem({
        id: "2",
        title: "Musk unveils new Tesla model",
        url: "https://example.com/2",
      }),
      makeItem({
        id: "3",
        title: "China trade talks resume",
        url: "https://example.com/3",
      }),
    ];
    const result = deduplicate(items);
    expect(result).toHaveLength(3);
  });

  it("should handle empty input", () => {
    const result = deduplicate([]);
    expect(result).toHaveLength(0);
  });

  it("should detect similar headlines via substring match", () => {
    const items = [
      makeItem({
        id: "1",
        url: "https://example.com/1",
        title: "Trump Announces New Tariffs on China Imports",
      }),
      makeItem({
        id: "2",
        url: "https://example.com/2",
        title: "Trump Announces New Tariffs on China",
      }),
    ];
    const result = deduplicate(items);
    expect(result).toHaveLength(1);
  });

  it("should not merge completely different headlines", () => {
    const items = [
      makeItem({
        id: "1",
        title: "Trump tariff news today",
        url: "https://example.com/1",
      }),
      makeItem({
        id: "2",
        title: "Weather forecast for weekend",
        url: "https://example.com/2",
      }),
    ];
    const result = deduplicate(items);
    expect(result).toHaveLength(2);
  });

  it("should prefer the higher priority source when merging similar headlines", () => {
    const items = [
      makeItem({
        id: "1",
        source: "gdelt",
        url: "https://source-a.com/1",
        title: "Trump tariff news",
      }),
      makeItem({
        id: "2",
        source: "google_news_rss",
        url: "https://source-b.com/2",
        title: "Trump tariff news",
      }),
    ];
    const result = deduplicate(items);
    expect(result).toHaveLength(1);
    expect(result[0].source).toBe("gdelt");
  });
});