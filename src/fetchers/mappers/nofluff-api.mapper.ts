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
  postings: NoFluffOffer[];
  totalCount: number;
  totalPages: number;
  criteriaSearch?: Record<string, unknown>;
}

/**
 * Mapper for NoFluffJobs internal REST API.
 */
export class NoFluffApiMapper implements ResponseMapper {
  readonly sourceName = "nofluffjobs_api";

  extractItems(rawJson: unknown): unknown[] {
    const response = rawJson as NoFluffResponse;
    if (!response || !Array.isArray(response.postings)) {
      return [];
    }
    return response.postings;
  }

  mapToRawNewsItem(item: unknown, query: string): RawNewsItem {
    const offer = item as NoFluffOffer;
    const now = new Date().toISOString();
    const snippet = this.buildSnippet(offer);

    return {
      id: uuidv4(),
      source: "nofluffjobs_api",
      title: `${offer.title} @ ${offer.name}`,
      url: `https://nofluffjobs.com/pl/job/${offer.url}`,
      publishedAt: now,
      snippet,
      query,
      fetchedAt: now,
    };
  }

  extractNextPage(_rawJson: unknown): number | null {
    return null;
  }

  extractTotalCount(rawJson: unknown): number | null {
    const response = rawJson as NoFluffResponse;
    return response?.totalCount ?? null;
  }

  private buildSnippet(offer: NoFluffOffer): string {
    const parts = this.buildSnippetParts(offer);
    return parts.filter(Boolean).join(" | ");
  }

  private buildSnippetParts(offer: NoFluffOffer): string[] {
    return [
      `Company: ${offer.name}`,
      this.formatLocation(offer),
      `Seniority: ${offer.seniority?.join(", ") ?? "N/A"}`,
      this.formatSalaryField(offer),
      this.formatSkillsField(offer),
    ];
  }

  private formatLocation(offer: NoFluffOffer): string {
    const location = offer.location?.places?.[0]?.city ?? "Poland";
    const remoteStr = offer.location?.fullyRemote ? "Fully Remote" : "On-site/Hybrid";
    return `Location: ${location} (${remoteStr})`;
  }

  private formatSalaryField(offer: NoFluffOffer): string {
    const salaryStr = this.formatSalary(offer.salary);
    return salaryStr ? `Salary: ${salaryStr}` : "";
  }

  private formatSkillsField(offer: NoFluffOffer): string {
    const skillsStr = this.extractSkills(offer);
    return skillsStr ? `Skills: ${skillsStr}` : "";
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