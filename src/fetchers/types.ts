import type { RawNewsItem } from "../data/models.js";
import { env } from "../config/env.js";
import { parseSourcePriority } from "../config/parsers.js";

/**
 * Bogatszy konfig do fetchowania — zamiast gołego stringa.
 * Pozwala przekazać filtry, limit i inne parametry do fetchera.
 */
export interface FetcherConfig {
  /** Główne zapytanie (słowa kluczowe, fraza wyszukiwania). */
  query: string;
  /** Opcjonalne filtry per-portal (np. experienceLevel, location). */
  filters?: Record<string, string>;
  /** Maksymalna liczba itemów do pobrania (0 = bez limitu). */
  maxItems?: number;
}

/**
 * Interfejs Fetcher — każdy adapter źródła implementuje tę metodę.
 */
export interface Fetcher {
  /** Pobiera newsy dla danego zapytania. */
  fetch(config: FetcherConfig): Promise<RawNewsItem[]>;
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