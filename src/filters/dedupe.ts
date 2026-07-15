import type { RawNewsItem } from "../data/models.js";
import { getSourcePriority } from "../fetchers/types.js";

/**
 * Zbiór angielskich stopwords do normalizacji headline'ów.
 */
const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "with",
  "by",
  "from",
  "as",
  "is",
  "it",
  "its",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "could",
  "should",
  "may",
  "might",
  "shall",
  "can",
  "not",
  "no",
  "nor",
  "so",
  "if",
  "than",
  "that",
  "this",
  "these",
  "those",
  "which",
  "who",
  "whom",
  "what",
  "when",
  "where",
  "why",
  "how",
  "all",
  "each",
  "every",
  "both",
  "few",
  "more",
  "most",
  "other",
  "some",
  "such",
  "only",
  "own",
  "same",
  "too",
  "very",
  "just",
  "about",
  "above",
  "after",
  "again",
  "against",
  "below",
  "between",
  "into",
  "through",
  "during",
  "before",
  "after",
  "up",
  "down",
  "out",
  "off",
  "over",
  "under",
  "then",
  "once",
  "here",
  "there",
]);

/**
 * Normalizuje headline: lowercase, usuwa interpunkcję, usuwa stopwords,
 * przycina whitespace.
 */
function normalizeHeadline(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\w\s]/g, "") // usuń interpunkcję
    .split(/\s+/)
    .filter((word) => !STOPWORDS.has(word) && word.length > 0)
    .join(" ")
    .trim();
}

/**
 * Sprawdza, czy dwa znormalizowane headline'y są wystarczająco podobne,
 * by uznać je za tę samą historię.
 *
 * Strategia: jeśli jeden headline zawiera drugi (lub vice versa) po
 * normalizacji, uznajemy za duplikat.
 */
function areSimilarHeadlines(a: string, b: string): boolean {
  const normA = normalizeHeadline(a);
  const normB = normalizeHeadline(b);

  if (normA === normB) return true;
  if (normA.length === 0 || normB.length === 0) return false;

  // Jeden zawiera drugi
  if (normA.includes(normB) || normB.includes(normA)) return true;

  // Wysokie podobieństwo słów (>= 70% wspólnych słów)
  const wordsA = new Set(normA.split(/\s+/));
  const wordsB = new Set(normB.split(/\s+/));
  const intersection = new Set([...wordsA].filter((w) => wordsB.has(w)));
  const union = new Set([...wordsA, ...wordsB]);
  const similarity = intersection.size / union.size;

  return similarity >= 0.7;
}

// ──────────────────────────────────────────────
// Deduplikacja
// ──────────────────────────────────────────────

/**
 * Deduplikuje listę newsów:
 * 1. Exact match po URL
 * 2. Po znormalizowanym headline (cross-source)
 * 3. Zachowuje źródło z wyższym priorytetem
 *
 * @param items - lista surowych newsów
 * @returns zdeduplikowana lista
 */
export function deduplicate(items: RawNewsItem[]): RawNewsItem[] {
  // Krok 1: Dedup po URL (exact match)
  const seenUrls = new Set<string>();
  const urlDeduped: RawNewsItem[] = [];

  for (const item of items) {
    if (seenUrls.has(item.url)) continue;
    seenUrls.add(item.url);
    urlDeduped.push(item);
  }

  // Krok 2: Dedup po znormalizowanym headline (cross-source)
  const groups: RawNewsItem[][] = [];

  for (const item of urlDeduped) {
    let added = false;

    for (const group of groups) {
      const representative = group[0];
      if (areSimilarHeadlines(item.title, representative.title)) {
        group.push(item);
        added = true;
        break;
      }
    }

    if (!added) {
      groups.push([item]);
    }
  }

  // Krok 3: Z każdej grupy wybierz źródło z najwyższym priorytetem
  const result: RawNewsItem[] = [];

  for (const group of groups) {
    // Sortuj malejąco po priorytecie źródła
    group.sort(
      (a, b) => getSourcePriority(b.source) - getSourcePriority(a.source)
    );
    result.push(group[0]);
  }

  return result;
}
