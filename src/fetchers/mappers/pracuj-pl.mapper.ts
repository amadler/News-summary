import { v4 as uuidv4 } from "uuid";
import type { RawNewsItem } from "../../data/models.js";
import type { ResponseMapper } from "./response-mapper.types.js";

/**
 * Pracuj.pl API response item shape.
 */
interface PracujOffer {
  jobTitle: string;
  companyName: string;
  salaryDisplayText?: string;
  lastPublicated: string;
  workModes?: string[];
  positionLevels?: string[];
  typesOfContract?: string[];
  offers?: Array<{
    displayWorkplace?: string;
    offerAbsoluteUri?: string;
  }>;
}

/**
 * Pracuj.pl API response shape.
 */
interface PracujResponse {
  offerGroupPage?: {
    singleOfferGroups?: Array<{
      offers: PracujOffer[];
    }>;
  };
  totalCount?: number;
}

/**
 * Mapper for Pracuj.pl internal REST API.
 *
 * Endpoint: GET https://massachusetts.pracuj.pl/recommendedJobOffers/listing/grouped
 * Pagination: offset-based (offset, limit)
 * Items are in `response.offerGroupPage.singleOfferGroups[].offers[]`.
 */
export class PracujPlMapper implements ResponseMapper {
  readonly sourceName = "pracujpl_api";

  extractItems(rawJson: unknown): unknown[] {
    const response = rawJson as PracujResponse;
    if (!response?.offerGroupPage?.singleOfferGroups) {
      return [];
    }

    // Flatten all offers from all groups
    const items: PracujOffer[] = [];
    for (const group of response.offerGroupPage.singleOfferGroups) {
      if (Array.isArray(group.offers)) {
        items.push(...group.offers);
      }
    }
    return items;
  }

  mapToRawNewsItem(item: unknown, query: string): RawNewsItem {
    const offer = item as PracujOffer;
    const now = new Date().toISOString();

    const location = offer.offers?.[0]?.displayWorkplace ?? "Poland";
    const workMode = offer.workModes?.[0] ?? "";
    const contractType = offer.typesOfContract?.[0] ?? "";
    const positionLevel = offer.positionLevels?.[0] ?? "";
    const salary = offer.salaryDisplayText ?? "";

    // Build snippet
    const snippet = [
      `Company: ${offer.companyName}`,
      location ? `Location: ${location}` : "",
      workMode ? `Work mode: ${workMode}` : "",
      contractType ? `Contract: ${contractType}` : "",
      positionLevel ? `Level: ${positionLevel}` : "",
      salary ? `Salary: ${salary}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    return {
      id: uuidv4(),
      source: "pracujpl_api",
      title: `${offer.jobTitle} @ ${offer.companyName}`,
      url: offer.offers?.[0]?.offerAbsoluteUri ?? "",
      publishedAt: offer.lastPublicated ?? now,
      snippet,
      query,
      fetchedAt: now,
    };
  }

  extractNextPage(rawJson: unknown): number | null {
    // Pracuj.pl uses offset-based pagination.
    // The engine handles auto-increment offset, so we return null.
    return null;
  }

  extractTotalCount(rawJson: unknown): number | null {
    const response = rawJson as PracujResponse;
    return response?.totalCount ?? null;
  }
}