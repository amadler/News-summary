import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import type { SchemaDefinition } from "../src/core/schema.types.js";
import type { RawNewsItem } from "../src/data/models.js";
import { autoSchema } from "../src/core/auto-schema.js";

// ============================================================================
// TODO: Import fetchers as needed
// ============================================================================
// import { GdeltFetcher } from "../src/fetchers/gdelt.fetcher.js";
// import { GoogleNewsRssFetcher } from "../src/fetchers/google-news-rss.fetcher.js";

// ============================================================================
// LLM Output Schema — Zod schema for the LLM's JSON response
// ============================================================================
// TODO: Define each field the LLM should extract.
// Użyj .describe("...") — z tego autoSchema wygeneruje prompt, SQL i sheets.
// Guidelines:
// - Use z.enum([...]) for fixed sets of values
// - Use z.union([z.number(), z.string()]) for numeric fields LLMs may return as strings
// - Use .min(1) for required strings
// - Use z.array(z.string()) for list fields

const OutputSchema = z.object({
  // TODO: Add fields with .describe() — np:
  // title: z.string().min(1).describe("Job title"),
  // company: z.string().min(1).describe("Company name"),
  // salary: z.union([z.number(), z.string()]).describe("Salary in PLN"),
  // isRemote: z.boolean().describe("Is fully remote"),
  // skills: z.array(z.string()).describe("Required skills"),
});

type LLMOutput = z.infer<typeof OutputSchema>;

// ============================================================================
// Auto-generate storage + output + prompt z Zod schema
// ============================================================================
// Jak dodasz pola do OutputSchema z .describe(), autoSchema wygeneruje:
// - CREATE TABLE / INSERT / mapToRow
// - sheetsColumns / sheetsMapToRow
// - systemPrompt
// const auto = autoSchema("TODO_table_name", OutputSchema);

// ============================================================================
// Schema Definition
// ============================================================================

const schema: SchemaDefinition<LLMOutput> = {
  // -------------------------------------------------------------------------
  // Identity
  // -------------------------------------------------------------------------
  name: "TODO: kebab-case-name",
  description: "TODO: One-line description of this research topic",

  // -------------------------------------------------------------------------
  // Phase 1: Fetch — data sources
  // -------------------------------------------------------------------------
  // TODO: Add fetchers. Remove or add as needed.
  fetchers: [
    // new GdeltFetcher(),
    // new GoogleNewsRssFetcher(),
  ],

  // -------------------------------------------------------------------------
  // Phase 2: Filter & Score (optional — remove if not needed)
  // -------------------------------------------------------------------------
  // TODO: Add keywords for filtering (optional)
  // keywords: [
  //   "keyword1",
  //   "keyword2",
  // ],

  // TODO: Add scorer function (optional)
  // scorer: (item: RawNewsItem): number => {
  //   let score = 0;
  //   const text = `${item.title} ${item.snippet ?? ""}`.toLowerCase();
  //   // if (text.includes("keyword")) score += N;
  //   return score;
  // },

  // -------------------------------------------------------------------------
  // Phase 3: LLM Extraction
  // -------------------------------------------------------------------------
  llm: {
    // systemPrompt — auto-generowany z .describe() pól w OutputSchema
    outputSchema: OutputSchema,

    // Optional: customize the user prompt for each news item
    // buildUserPrompt: (news: RawNewsItem): string => {
    //   return `Classify the following...\n\nTitle: ${news.title}\nSnippet: ${news.snippet ?? ""}\nSource: ${news.source}`;
    // },
  },

  // -------------------------------------------------------------------------
  // Phase 3b: Transform (optional — remove if not needed)
  // -------------------------------------------------------------------------
  // transform: (data: LLMOutput, original: RawNewsItem): TransformedData => {
  //   return {
  //     id: uuidv4(),
  //     // ... map fields
  //   };
  // },

  // -------------------------------------------------------------------------
  // Phase 4 + 5: Storage + Output — auto-generowane z OutputSchema
  // -------------------------------------------------------------------------
  // Odkomentuj jak zdefiniujesz pola w OutputSchema:
  // storage: auto.storage,
  // output: auto.output,
  //
  // Możesz nadpisać pojedyncze pola:
  // storage: { ...auto.storage, createIndexesSQL: "CREATE INDEX ..." },
  // output: { ...auto.output, sheetTabName: "My Tab" },
};

export default schema;