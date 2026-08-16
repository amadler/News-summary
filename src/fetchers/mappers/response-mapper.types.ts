import type { RawNewsItem } from "../../data/models.js";

/**
 * ResponseMapper — per-portal mapper that knows how to extract
 * items from a portal-specific JSON response and map them to RawNewsItem.
 *
 * The HttpFetcherEngine calls these methods in sequence:
 * 1. extractItems(rawJson) — get the array of raw items from the response
 * 2. mapToRawNewsItem(item, source, query) — map each item to RawNewsItem
 * 3. extractNextPage(rawJson) — optionally get the next page cursor/offset/page
 */
export interface ResponseMapper {
  /** Human-readable name of the portal (for logging). */
  readonly sourceName: string;

  /**
   * Extract the array of raw items from the portal's JSON response.
   * Returns an empty array if the response is empty or malformed.
   */
  extractItems(rawJson: unknown): unknown[];

  /**
   * Map a single raw item (from extractItems) to a RawNewsItem.
   * @param item — a single element from the array returned by extractItems
   * @param query — the original search query (for attribution)
   */
  mapToRawNewsItem(item: unknown, query: string): RawNewsItem;

  /**
   * Optionally extract the next page parameter from the JSON response.
   * Return null when there are no more pages.
   *
   * - For offset-based pagination: return the next offset number
   * - For page-based pagination: return the next page number
   * - For cursor-based: return the next cursor string
   */
  extractNextPage?(rawJson: unknown): number | string | null;

  /**
   * Get the total number of items available (for early termination).
   * Return null if unknown.
   */
  extractTotalCount?(rawJson: unknown): number | null;
}