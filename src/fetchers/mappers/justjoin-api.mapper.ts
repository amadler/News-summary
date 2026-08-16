import { v4 as uuidv4 } from "uuid";
import type { RawNewsItem } from "../../data/models.js";
import type { ResponseMapper } from "./response-mapper.types.js";

/**
 * JustJoin.it API response item shape.
 */
interface JustJoinOffer {
  id: string;
  title: string;
  slug: string;
  city: string;
  workplaceType: "remote" | "hybrid" | "office";
  companyName: string;
  publishedAt: string;
  requiredSkills: Array<{ name: string; level: number }>;
  employmentTypes?: Array<{
    type: string;
    from: number;
    to: number;
    currency: string;
  }>;
}

/**
 * JustJoin.it API response shape.
 */
interface JustJoinResponse {
  offers: JustJoinOffer[];
  total?: number;
}

/**
 * Mapper for JustJoin.it internal REST API.
 *
 * Endpoint: GET https://justjoin.it/api/candidate-api/offers
 * Pagination: offset-based (from, itemsCount)
 * Items are in `response.offers[]`.
 */
export class JustJoinApiMapper implements ResponseMapper {
  readonly sourceName = "justjoin_api";

  extractItems(rawJson: unknown): unknown[] {
    const response = rawJson as JustJoinResponse;
    if (!response || !Array.isArray(response.offers)) {
      return [];
    }
    return response.offers;
  }

  mapToRawNewsItem(item: unknown, query: string): RawNewsItem {
    const offer = item as JustJoinOffer;
    const now = new Date().toISOString();

    // Build salary string from B2B employment type
    const salaryStr = this.formatSalary(offer.employmentTypes);

    // Build skills string
    const skillsStr = offer.requiredSkills
      .map((s) => s.name)
      .join(", ");

    // Build snippet
    const snippet = [
      `Company: ${offer.companyName}`,
      `Location: ${offer.city}`,
      `Remote: ${offer.workplaceType}`,
      salaryStr ? `Salary: ${salaryStr}` : "",
      skillsStr ? `Skills: ${skillsStr}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    return {
      id: uuidv4(),
      source: "justjoin_api",
      title: `${offer.title} @ ${offer.companyName}`,
      url: `https://justjoin.it/offers/${offer.slug}`,
      publishedAt: offer.publishedAt ?? now,
      snippet,
      query,
      fetchedAt: now,
    };
  }

  extractTotalCount(rawJson: unknown): number | null {
    const response = rawJson as JustJoinResponse;
    return response?.total ?? null;
  }

  /**
   * Format salary from employment types array.
   * Prefers B2B, falls back to first available.
   */
  private formatSalary(
    types?: Array<{ type: string; from: number; to: number; currency: string }>,
  ): string {
    if (!types || types.length === 0) return "";

    const b2b = types.find((t) => t.type === "b2b");
    const preferred = b2b ?? types[0];

    if (preferred.from === 0 && preferred.to === 0) return "";

    const from = preferred.from.toLocaleString("pl-PL");
    const to = preferred.to.toLocaleString("pl-PL");
    return `${from} - ${to} ${preferred.currency} ${preferred.type.toUpperCase()}`;
  }
}