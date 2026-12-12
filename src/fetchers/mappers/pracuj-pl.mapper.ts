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
 */
export class PracujPlMapper implements ResponseMapper {
  readonly sourceName = "pracujpl_api";

  extractItems(rawJson: unknown): unknown[] {
    const response = rawJson as PracujResponse;
    if (!response?.offerGroupPage?.singleOfferGroups) {
      return [];
    }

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
    const snippet = this.buildSnippet(offer);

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

  extractNextPage(_rawJson: unknown): number | null {
    return null;
  }

  extractTotalCount(rawJson: unknown): number | null {
    const response = rawJson as PracujResponse;
    return response?.totalCount ?? null;
  }

  private buildSnippet(offer: PracujOffer): string {
    const parts = this.buildSnippetParts(offer);
    return parts.filter(Boolean).join(" | ");
  }

  private buildSnippetParts(offer: PracujOffer): string[] {
    return [
      `Company: ${offer.companyName}`,
      this.formatLocation(offer),
      this.formatWorkMode(offer),
      this.formatContractType(offer),
      this.formatPositionLevel(offer),
      this.formatSalaryField(offer),
    ];
  }

  private formatLocation(offer: PracujOffer): string {
    const location = offer.offers?.[0]?.displayWorkplace ?? "Poland";
    return location ? `Location: ${location}` : "";
  }

  private formatWorkMode(offer: PracujOffer): string {
    const workMode = offer.workModes?.[0] ?? "";
    return workMode ? `Work mode: ${workMode}` : "";
  }

  private formatContractType(offer: PracujOffer): string {
    const contractType = offer.typesOfContract?.[0] ?? "";
    return contractType ? `Contract: ${contractType}` : "";
  }

  private formatPositionLevel(offer: PracujOffer): string {
    const positionLevel = offer.positionLevels?.[0] ?? "";
    return positionLevel ? `Level: ${positionLevel}` : "";
  }

  private formatSalaryField(offer: PracujOffer): string {
    const salary = offer.salaryDisplayText ?? "";
    return salary ? `Salary: ${salary}` : "";
  }
}