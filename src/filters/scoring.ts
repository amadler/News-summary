import type { RawNewsItem } from "../data/models.js";
import { getSourcePriority } from "../fetchers/types.js";

// ──────────────────────────────────────────────
// Słowa kluczowe do scoringu
// ──────────────────────────────────────────────

const ACTORS_LOWER = ["trump", "musk"];
const THEMES_LOWER = [
  "tariffs",
  "china",
  "fed",
  "dollar",
  "oil",
  "iran",
  "crypto",
  "tesla",
  "dogecoin",
  "openai",
  "xai",
  "ai",
];

const OPINION_INDICATORS = [
  "opinion",
  "analysis",
  "why",
  "how",
  "what to expect",
  "outlook",
  "forecast",
  "prediction",
];

const CLICKBAIT_INDICATORS = [
  "shocked",
  "shocking",
  "you won't believe",
  "mind-blowing",
  "jaw-dropping",
  "unbelievable",
  "this is why",
  "the truth about",
  "what happens next",
  "experts say",
  "here's why",
  "just in",
  "breaking",
  "exclusive",
  "revealed",
  "stunning",
  "massive",
  "epic",
  "insane",
  "crazy",
];

// ──────────────────────────────────────────────
// Scoring
// ──────────────────────────────────────────────

/**
 * Punktuje pojedynczy news według reguł:
 * - +3 jeśli aktor (Trump/Musk) w headline
 * - +2 jeśli temat w headline
 * - +2 jeśli źródło z whitelisty (priorytet > 0)
 * - +1 jeśli recency < 6h
 * - -2 jeśli opinia/analiza
 * - -3 jeśli clickbait
 */
export function scoreNewsItem(item: RawNewsItem): number {
  let score = 0;
  const titleLower = item.title.toLowerCase();
  const snippetLower = (item.snippet ?? "").toLowerCase();
  const combined = `${titleLower} ${snippetLower}`;

  // +3 actor w headline
  if (ACTORS_LOWER.some((actor) => titleLower.includes(actor))) {
    score += 3;
  }

  // +2 theme w headline
  if (THEMES_LOWER.some((theme) => titleLower.includes(theme))) {
    score += 2;
  }

  // +2 source whitelist (priorytet > 0)
  if (getSourcePriority(item.source) > 0) {
    score += 2;
  }

  // +1 recency (< 6h)
  if (isRecent(item.publishedAt, 6)) {
    score += 1;
  }

  // -2 opinion
  if (OPINION_INDICATORS.some((indicator) => combined.includes(indicator))) {
    score -= 2;
  }

  // -3 clickbait
  if (CLICKBAIT_INDICATORS.some((indicator) => combined.includes(indicator))) {
    score -= 3;
  }

  return score;
}

/**
 * Sprawdza, czy data publikacji jest wcześniejsza niż `hours` godzin.
 */
function isRecent(publishedAt: string, hours: number): boolean {
  const published = new Date(publishedAt).getTime();
  const now = Date.now();
  const diffMs = now - published;
  const diffHours = diffMs / (1000 * 60 * 60);
  return diffHours >= 0 && diffHours <= hours;
}

// ──────────────────────────────────────────────
// Rank & Cap
// ──────────────────────────────────────────────

/**
 * Sortuje newsy po score (malejąco) i przycina do `maxItems`.
 * Zwraca tylko newsy z score >= `minScore`.
 *
 * @param items - lista newsów
 * @param maxItems - maksymalna liczba wyników (domyślnie 30)
 * @param minScore - minimalny score (domyślnie 3)
 */
export function rankAndCap(
  items: RawNewsItem[],
  maxItems = 30,
  minScore = 3
): RawNewsItem[] {
  return items
    .map((item) => ({
      item,
      score: scoreNewsItem(item),
    }))
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems)
    .map((entry) => entry.item);
}
