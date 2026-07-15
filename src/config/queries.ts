import { env } from "./env.js";

/**
 * Pojedyncze zapytanie GDELT (OR-combined w URL).
 * GDELT API: https://api.gdeltproject.org/api/v2/doc/doc
 *
 * Dokumentacja: query łączy słowa OR-em automatycznie.
 * Używamy jednego zapytania OR z wszystkimi aktorami/tematami.
 */
export const gdeltQuery = {
  /** Główne zapytanie OR — wszyscy aktorzy i tematy */
  query: "Trump tariff China OR Trump Fed rate OR Elon Musk Tesla OR oil Middle East OR Trump China trade",
  /** Maksymalna liczba wyników */
  maxResults: env.GDELT_MAX_RESULTS,
  /** Zakres czasowy (ostatnie 24h) */
  timeRange: "24h",
  /** Format odpowiedzi */
  mode: "ArtList",
  /** Sortowanie */
  sort: "DateDesc",
} as const;

/**
 * Lista zapytań Google News RSS.
 * Każda fraza to osobne zapytanie RSS.
 * Google News RSS: https://news.google.com/rss/search?q={query}&hl=en-US&gl=US
 */
export const googleNewsQueries: string[] = [
  "Trump tariff China",
  "Trump Federal Reserve",
  "Elon Musk Tesla",
  "Middle East oil",
  "China trade war",
];

/**
 * Zwraca listę wszystkich zapytań Google News RSS z URL-ami.
 */
export function getGoogleNewsUrls(): string[] {
  return googleNewsQueries.map(
    (q) =>
      `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US`
  );
}

/**
 * Zwraca URL GDELT API.
 */
export function getGdeltUrl(): string {
  const base = "https://api.gdeltproject.org/api/v2/doc/doc";
  const params = new URLSearchParams({
    query: gdeltQuery.query,
    maxrecords: String(gdeltQuery.maxResults),
    mode: gdeltQuery.mode,
    sort: gdeltQuery.sort,
    format: "json",
    timespan: gdeltQuery.timeRange,
  });
  return `${base}?${params.toString()}`;
}
