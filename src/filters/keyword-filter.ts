import type { RawNewsItem } from "../data/models.js";
import { env } from "../config/env.js";
import { parseCommaList } from "../config/parsers.js";

/**
 * Prekompilowana lista słów kluczowych (lowercase) z env.
 */
const KEYWORDS_LOWER: string[] = (() => {
  const actors = parseCommaList(env.KEYWORD_ACTORS);
  const themes = parseCommaList(env.KEYWORD_THEMES);
  return [...actors, ...themes].map((k) => k.toLowerCase());
})();

/**
 * Filtruje newsy, pozostawiając tylko te, które zawierają w tytule lub
 * snippetcie co najmniej jednego aktora lub temat z konfiguracji.
 *
 * @param items - lista surowych newsów
 * @returns przefiltrowana lista (tylko pasujące)
 */
export function filterByKeywords(items: RawNewsItem[]): RawNewsItem[] {
  return items.filter((item) => {
    const text = `${item.title} ${item.snippet ?? ""}`.toLowerCase();
    return KEYWORDS_LOWER.some((keyword) => text.includes(keyword));
  });
}