import { v4 as uuidv4 } from "uuid";
import type { RawNewsItem } from "../../data/models.js";
import type { ResponseMapper } from "./response-mapper.types.js";

/**
 * NoFluffJobs API response item shape.
 */
interface NoFluffOffer {
  id: string;
  title: string;
  name: string;
  url: string;
  seniority: string[];
  salary: {
    from: number;
    to: number;
    type: string;
    currency: string;
  };
  location: {
    places: Array<{ city: string }>;
    fullyRemote: boolean;
  };
  tiles?: {
    values: Array<{
      type: string;
      value: string;
    }>;
  };
}

/**
 * NoFluffJobs API response shape.
 */
interface NoFluffResponse {
  posting: {
    pageSize: number;
    pageTo: number;
    totalCount: number;
  };
  searchMeta?: {
    totalCount: number;
  };
}

/**
 * The actual offers array is at the top level of the response.
 * NFJ returns an array of offers directly.
 */
type NoFluffApiResponse = NoFluffOffer[];

/**
 * Mapper for NoFluffJobs internal REST API.
 *
 * Endpoint: POST https://nofluffjobs.com/api/search/posting
 * Pagination: page-based (pageTo, pageSize)
 * Items are the top-level array in the response.
 */
export class NoFluffApiMapper implements ResponseMapper {
  readonly sourceName = "nofluffjobs_api";

  extractItems(rawJson: unknown): unknown[] {
    if (!Array.isArray(rawJson)) {
      return [];
    }
    return rawJson;
  }

  mapToRawNewsItem(item: unknown, query: string): RawNewsItem {
    const offer = item as NoFluffOffer;
    const now = new Date().toISOString();

    // Build salary string
    const salaryStr = this.formatSalary(offer.salary);

    // Build skills string
    const skillsStr = this.extractSkills(offer);

    // Build location
    const location = offer.location?.places?.[0]?.city ?? "Poland";
    const remoteStr = offer.location?.fullyRemote ? "Fully Remote" : "On-site/Hybrid";

    // Build snippet
    const snippet = [
      `Company: ${offer.name}`,
      `Location: ${location} (${remoteStr})`,
      `Seniority: ${offer.seniority?.join(", ") ?? "N/A"}`,
      salaryStr ? `Salary: ${salaryStr}` : "",
      skillsStr ? `Skills: ${skillsStr}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    return {
      id: uuidv4(),
      source: "nofluffjobs_api",
      title: `${offer.title} @ ${offer.name}`,
      url: `https://nofluffjobs.com/pl/job/${offer.url}`,
      publishedAt: now, // NFJ doesn't provide publish date in search results
      snippet,
      query,
      fetchedAt: now,
    };
  }

  extractNextPage(rawJson: unknown): number | null {
    // NFJ doesn't expose page info in the response array itself.
    // We use the posting metadata from the response wrapper.
    // The response shape is: { posting: { pageTo, totalCount }, ...offers[] }
    // We handle this via the engine's auto-increment page strategy.
    return null;
  }

  extractTotalCount(rawJson: unknown): number | null {
    const response = rawJson as NoFluffResponse;
    return response?.searchMeta?.totalCount ?? response?.posting?.totalCount ?? null;
  }

  private formatSalary(salary: NoFluffOffer["salary"]): string {
    if (!salary) return "";
    const from = salary.from.toLocaleString("pl-PL");
    const to = salary.to.toLocaleString("pl-PL");
    return `${from} - ${to} ${salary.currency} ${salary.type.toUpperCase()}`;
  }

  private extractSkills(offer: NoFluffOffer): string {
    if (!offer.tiles?.values) return "";
    return offer.tiles.values
      .filter((t) => t.type === "requirement")
      .map((t) => t.value)
      .join(", ");
  }
}