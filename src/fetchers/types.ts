import type { RawNewsItem } from "../data/models.js";
import { env } from "../config/env.js";
import { parseSourcePriority } from "../config/parsers.js";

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
 * Mapa priorytetów źródeł — parsowana z env.SOURCE_PRIORITY.
 * Format: "gdelt=10,google_news_rss=5"
 * Wyższy priorytet = źródło zostaje zachowane przy konflikcie.
 */
const SOURCE_PRIORITY: Record<string, number> = parseSourcePriority(env.SOURCE_PRIORITY);

/**
 * Zwraca priorytet źródła (domyślnie 0 jeśli nieznane).
 */
export function getSourcePriority(source: string): number {
  return SOURCE_PRIORITY[source] ?? 0;
}