/**
 * Helper functions for parsing environment variable values.
 */

/**
 * Parse a comma-separated string into a trimmed array of non-empty strings.
 * Example: "Trump,Musk" → ["Trump", "Musk"]
 */
export function parseCommaList(value: string): string[] {
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

/**
 * Parse a "key=value,key=value" string into a Record.
 * Example: "gdelt=10,google_news_rss=5" → { gdelt: 10, google_news_rss: 5 }
 */
export function parseSourcePriority(value: string): Record<string, number> {
  const map: Record<string, number> = {};
  for (const entry of value.split(",")) {
    const [key, val] = entry.split("=").map((s) => s.trim());
    if (key && val !== undefined) {
      map[key] = Number(val);
    }
  }
  return map;
}