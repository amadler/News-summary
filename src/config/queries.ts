import { env } from "./env.js";
import { parseCommaList } from "./parsers.js";

/**
 * Zwraca URL GDELT API z konfigurowalnym zapytaniem z env.
 * GDELT API: https://api.gdeltproject.org/api/v2/doc/doc
 */
export function getGdeltUrl(): string {
  const base = "https://api.gdeltproject.org/api/v2/doc/doc";
  const params = new URLSearchParams({
    query: env.GDELT_QUERY,
    maxrecords: String(env.GDELT_MAX_RESULTS),
    mode: "ArtList",
    sort: "DateDesc",
    format: "json",
    timespan: env.GDELT_TIMESPAN,
  });
  return `${base}?${params.toString()}`;
}

/**
 * Zwraca listę URL-i Google News RSS z konfigurowalnych zapytań z env.
 * Google News RSS: https://news.google.com/rss/search?q={query}&hl=en-US&gl=US
 */
export function getGoogleNewsUrls(): string[] {
  const queries = parseCommaList(env.GOOGLE_NEWS_QUERIES);
  return queries.map(
    (q) =>
      `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US`,
  );
}