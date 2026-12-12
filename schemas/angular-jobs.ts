import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import type { SchemaDefinition } from "../src/core/schema.types.js";
import type { RawNewsItem } from "../src/data/models.js";
import { JustJoinApiFetcher } from "../src/fetchers/justjoin-api.fetcher.js";
import { NoFluffJobsApiFetcher } from "../src/fetchers/nofluff-api.fetcher.js";
import { PracujPlApiFetcher } from "../src/fetchers/pracuj-pl.fetcher.js";
import { autoSchema } from "../src/core/auto-schema.js";

// ─────────────────────────────────────────────────────────────
// LLM Output Schema
// ─────────────────────────────────────────────────────────────

const AngularJobsOutputSchema = z.object({
  title: z.string().min(1).describe("Job title"),
  company: z.string().min(1).describe("Company name"),
  salaryMin: z.union([z.number(), z.string()]).describe("Minimum salary"),
  salaryMax: z.union([z.number(), z.string()]).describe("Maximum salary"),
  location: z.string().min(1).describe("Job location"),
  remote: z.boolean().describe("Is fully remote"),
  technologies: z.array(z.string()).describe("Required technologies"),
  experienceLevel: z.enum(["junior", "mid", "senior", "lead"]).describe("Experience level"),
  industry: z.string().min(1).describe("Company industry"),
  contractType: z.string().min(1).describe("Contract type"),
  myScore: z.number().int().min(1).max(10).describe("Match score 1-10"),
});

type AngularJobsLLMOutput = z.infer<typeof AngularJobsOutputSchema>;

// ─────────────────────────────────────────────────────────────
// Transformed type — adds UUID
// ─────────────────────────────────────────────────────────────

interface AngularJobsTransformed {
  id: string;
  url: string;
  title: string;
  company: string;
  salaryMin: number;
  salaryMax: number;
  location: string;
  remote: boolean;
  technologies: string[];
  experienceLevel: string;
  industry: string;
  contractType: string;
  myScore: number;
  createdAt: string;
}

// ── Auto-generate storage + output ─────────────────────────

const auto = autoSchema("angular_jobs", AngularJobsOutputSchema);

// ─────────────────────────────────────────────────────────────
// Schema Definition
// ─────────────────────────────────────────────────────────────

const angularJobsSchema: SchemaDefinition<
  AngularJobsLLMOutput,
  AngularJobsTransformed
> = {
  name: "angular-jobs",
  description:
    "Senior Frontend Developer (Angular) job listings — hybryda/office, salary >= 18k PLN B2B, preferowane nowe technologie, przemysł, eko",

  // ── Phase 1: Fetch ──────────────────────────────────────
  defaultQuery: "angular",
  maxItems: 20,
  fetchers: [
    new JustJoinApiFetcher(),
    new NoFluffJobsApiFetcher(),
    new PracujPlApiFetcher(),
  ],

  // ── Phase 2: Filter & Score ─────────────────────────────
  keywords: [
    "Angular",
    "Senior",
    "Frontend",
    "TypeScript",
    "JavaScript",
    "Developer",
  ],

  scorer: (item: RawNewsItem): number => {
    let score = 0;
    const text = `${item.title} ${item.snippet ?? ""}`.toLowerCase();

    // Salary >= 18k PLN B2B
    if (
      text.includes("18") ||
      text.includes("20") ||
      text.includes("22") ||
      text.includes("25") ||
      text.includes("30")
    )
      score += 10;

    // Hybryda / office preferred
    if (text.includes("hybryda") || text.includes("stacjonarnie"))
      score += 5;
    if (text.includes("zdalna") || text.includes("remote")) score += 1;

    // New tech stack
    const newTech = [
      "react",
      "node",
      "aws",
      "docker",
      "graphql",
      "kubernetes",
      "k8s",
      "gcp",
      "azure",
      "nestjs",
      "microservices",
    ];
    for (const tech of newTech) {
      if (text.includes(tech)) score += 3;
    }

    // Industry / eco
    const industryEco = [
      "przemysł",
      "eko",
      "green",
      "energy",
      "manufacturing",
      "industry",
      "eco",
      "renewable",
      "cleantech",
    ];
    for (const word of industryEco) {
      if (text.includes(word)) score += 3;
    }

    // Banks / formal institutions — penalty
    const badWords = [
      "bank",
      "ubezpieczenie",
      "fundusz",
      "finanse",
      "formal",
      "korporacja",
    ];
    for (const word of badWords) {
      if (text.includes(word)) score -= 10;
    }

    // Angular bonus
    if (text.includes("angular")) score += 5;

    return Math.max(0, score);
  },

  // ── Phase 3: LLM Extraction ─────────────────────────────
  llm: {
    outputSchema: AngularJobsOutputSchema,
    // systemPrompt — auto-generowany z .describe() powyżej

    buildUserPrompt: (news: RawNewsItem): string => {
      return `Extract job listing details from the following offer.

Return a JSON object with these fields:
- "title": job title (string)
- "company": company name (string)
- "salaryMin": minimum salary (number or string)
- "salaryMax": maximum salary (number or string)
- "location": job location (string)
- "remote": boolean (true if fully remote)
- "technologies": array of required technologies (string[])
- "experienceLevel": one of "junior", "mid", "senior", "lead"
- "industry": company industry (string)
- "contractType": type of contract (string)
- "myScore": integer 1-10 — how well this matches a senior Angular dev looking for hybrid/office, modern tech, industry/eco, >=18k PLN B2B

Job title: ${news.title}
Description: ${news.snippet ?? "(no description)"}
Source: ${news.source}
Published: ${news.publishedAt}`;
    },
  },

  // ── Phase 3b: Transform — add UUID + URL ───────────────
  transform: (
    data: AngularJobsLLMOutput,
    original: RawNewsItem
  ): AngularJobsTransformed => ({
    id: uuidv4(),
    url: original.url,
    title: data.title,
    company: data.company,
    salaryMin: Number(data.salaryMin),
    salaryMax: Number(data.salaryMax),
    location: data.location,
    remote: data.remote,
    technologies: data.technologies,
    experienceLevel: data.experienceLevel,
    industry: data.industry,
    contractType: data.contractType,
    myScore: data.myScore,
    createdAt: new Date().toISOString(),
  }),

  // ── Phase 4: Storage — auto-generowane ─────────────────
  storage: auto.storage as any,

  // ── Phase 5: Output — auto + URL ───────────────────────
  output: {
    sheetsColumns: [...auto.output.sheetsColumns, "Url"],
    mapToRow: (item: AngularJobsTransformed): (string | number | boolean)[] => [
      ...auto.output.mapToRow(item as any),
      item.url,
    ],
  },
};

export default angularJobsSchema;
