import type { RawNewsItem } from "../data/models.js";

/**
 * Lista aktorów MVP — nazwy własne, które identyfikują osobę.
 */
const ACTORS: string[] = ["Trump", "Musk"];

/**
 * Lista tematów MVP — słowa kluczowe identyfikujące temat.
 */
const THEMES: string[] = [
  "tariffs",
  "China",
  "Fed",
  "dollar",
  "oil",
  "Iran",
  "crypto",
  "Tesla",
  "Dogecoin",
  "OpenAI",
  "xAI",
  "AI",
];

/**
 * Wszystkie słowa kluczowe (aktory + tematy) — prekompilowane do lowercase.
 */
const KEYWORDS_LOWER: string[] = [
  ...ACTORS.map((a) => a.toLowerCase()),
  ...THEMES.map((t) => t.toLowerCase()),
];

/**
 * Filtruje newsy, pozostawiając tylko te, które zawierają w tytule lub
 * snippetcie co najmniej jednego aktora lub temat z listy MVP.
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
