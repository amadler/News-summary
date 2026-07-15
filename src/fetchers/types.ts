import type { RawNewsItem } from "../data/models.js";

/**
 * Interfejs Fetcher — każdy adapter źródła implementuje tę metodę.
 */
export interface Fetcher {
  /** Pobiera newsy dla danego zapytania. */
  fetch(query: string): Promise<RawNewsItem[]>;
}

/**
 * Metadane źródła: nazwa i priorytet (wyższy = ważniejszy).
 */
export interface FetcherSource {
  name: string;
  priority: number;
}

/**
 * Mapa priorytetów źródeł — używana przy deduplikacji cross-source.
 * Wyższy priorytet = źródło zostaje zachowane przy konflikcie.
 */
export const SOURCE_PRIORITY: Record<string, number> = {
  gdelt: 10,
  google_news_rss: 5,
};

/**
 * Zwraca priorytet źródła (domyślnie 0 jeśli nieznane).
 */
export function getSourcePriority(source: string): number {
  return SOURCE_PRIORITY[source] ?? 0;
}
