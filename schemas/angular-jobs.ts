import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import type { SchemaDefinition } from "../src/core/schema.types.js";
import type { RawNewsItem } from "../src/data/models.js";
import { JustJoinApiFetcher } from "../src/fetchers/justjoin-api.fetcher.js";
import { NoFluffJobsApiFetcher } from "../src/fetchers/nofluff-api.fetcher.js";
import { PracujPlApiFetcher } from "../src/fetchers/pracuj-pl.fetcher.js";

// ─────────────────────────────────────────────────────────────
// LLM Output Schema
// ─────────────────────────────────────────────────────────────

const AngularJobsOutputSchema = z.object({
  title: z.string().min(1),
  company: z.string().min(1),
  salaryMin: z.union([z.number(), z.string()]),
  salaryMax: z.union([z.number(), z.string()]),
  location: z.string().min(1),
  remote: z.boolean(),
  technologies: z.array(z.string()),
  experienceLevel: z.enum(["junior", "mid", "senior", "lead"]),
  industry: z.string().min(1),
  contractType: z.string().min(1),
  myScore: z.number().int().min(1).max(10),
});

type AngularJobsLLMOutput = z.infer<typeof AngularJobsOutputSchema>;

// ─────────────────────────────────────────────────────────────
// Transformed type — adds UUID
// ─────────────────────────────────────────────────────────────

interface AngularJobsTransformed {
  id: string;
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
  defaultQuery: "angular senior frontend",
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
    systemPrompt:
      "You are a job listing analyzer for a senior frontend developer job search system. " +
      "Extract structured data from each job listing. " +
      "Always respond with valid JSON. " +
      "Be precise about salary ranges, technologies, and experience level. " +
      "Rate myScore 1-10 based on how well the listing matches a senior Angular developer " +
      "looking for hybrid/office work, modern tech stack, industry/eco sector, salary >= 18k PLN B2B.",

    outputSchema: AngularJobsOutputSchema,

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

  // ── Phase 3b: Transform — add UUID ──────────────────────
  transform: (
    data: AngularJobsLLMOutput,
    _original: RawNewsItem
  ): AngularJobsTransformed => ({
    id: uuidv4(),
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

  // ── Phase 4: Storage ────────────────────────────────────
  storage: {
    createTableSQL: `
      CREATE TABLE IF NOT EXISTS angular_jobs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        company TEXT NOT NULL,
        salary_min REAL,
        salary_max REAL,
        location TEXT,
        remote INTEGER,
        technologies TEXT,
        experience_level TEXT,
        industry TEXT,
        contract_type TEXT,
        my_score INTEGER,
        created_at TEXT NOT NULL
      );
    `,
    createIndexesSQL: `
      CREATE INDEX IF NOT EXISTS idx_angular_jobs_created ON angular_jobs(created_at);
      CREATE INDEX IF NOT EXISTS idx_angular_jobs_score ON angular_jobs(my_score);
    `,
    insertSQL: `
      INSERT INTO angular_jobs (id, title, company, salary_min, salary_max, location, remote, technologies, experience_level, industry, contract_type, my_score, created_at)
      VALUES (@id, @title, @company, @salaryMin, @salaryMax, @location, @remote, @technologies, @experienceLevel, @industry, @contractType, @myScore, @createdAt)
    `,
    mapToRow: (
      item: AngularJobsTransformed
    ): Record<string, unknown> => ({
      id: item.id,
      title: item.title,
      company: item.company,
      salaryMin: item.salaryMin,
      salaryMax: item.salaryMax,
      location: item.location,
      remote: item.remote ? 1 : 0,
      technologies: JSON.stringify(item.technologies),
      experienceLevel: item.experienceLevel,
      industry: item.industry,
      contractType: item.contractType,
      myScore: item.myScore,
      createdAt: item.createdAt,
    }),
  },

  // ── Phase 5: Output ─────────────────────────────────────
  output: {
    sheetTabName: "Angular Jobs",
    sheetsColumns: [
      "Date",
      "Title",
      "Company",
      "Salary Min",
      "Salary Max",
      "Location",
      "Remote",
      "Tech Stack",
      "Experience Level",
      "Industry",
      "Contract Type",
      "My Score",
    ],
    mapToRow: (
      item: AngularJobsTransformed
    ): (string | number | boolean)[] => [
      item.createdAt,
      item.title,
      item.company,
      item.salaryMin,
      item.salaryMax,
      item.location,
      item.remote ? "Hybrid/Office" : "Remote",
      item.technologies.join(", "),
      item.experienceLevel,
      item.industry,
      item.contractType,
      item.myScore,
    ],
  },
};

export default angularJobsSchema;
