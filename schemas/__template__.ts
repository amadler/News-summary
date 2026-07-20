import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import type { SchemaDefinition } from "../src/core/schema.types.js";
import type { RawNewsItem } from "../src/data/models.js";

// ============================================================================
// TODO: Import fetchers as needed
// ============================================================================
// import { GdeltFetcher } from "../src/fetchers/gdelt.fetcher.js";
// import { GoogleNewsRssFetcher } from "../src/fetchers/google-news-rss.fetcher.js";

// ============================================================================
// LLM Output Schema — Zod schema for the LLM's JSON response
// ============================================================================
// TODO: Define each field the LLM should extract.
// Guidelines:
// - Use z.enum([...]) for fixed sets of values
// - Use z.union([z.number(), z.string()]) for numeric fields LLMs may return as strings
// - Use .min(1) for required strings
// - Use z.array(z.string()) for list fields

const OutputSchema = z.object({
  // TODO: Add fields
  // example: title: z.string().min(1),
  // example: company: z.string().min(1),
  // example: salary: z.union([z.number(), z.string()]),
  // example: isRemote: z.boolean(),
  // example: skills: z.array(z.string()),
});

type LLMOutput = z.infer<typeof OutputSchema>;

// ============================================================================
// Transformed type (optional — remove if using passthrough)
// ============================================================================
// TODO: If post-LLM transformation is needed, define the output interface here.
// interface TransformedData {
//   id: string;
//   // ... fields
// }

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
    systemPrompt:
      "TODO: Write the system prompt. " +
      "Be specific about the format, tone, and constraints. " +
      "Always respond with valid JSON.",

    outputSchema: OutputSchema,

    // Optional: customize the user prompt for each news item
    // buildUserPrompt: (news: RawNewsItem): string => {
    //   return `Classify the following news item...\n\nTitle: ${news.title}\nSnippet: ${news.snippet ?? ""}\nSource: ${news.source}`;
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
  // Phase 4: Storage — SQLite
  // -------------------------------------------------------------------------
  storage: {
    createTableSQL: `
      CREATE TABLE IF NOT EXISTS TODO_table_name (
        id TEXT PRIMARY KEY,
        -- TODO: Add columns matching your data
        created_at TEXT NOT NULL
      );
    `,
    // createIndexesSQL: `
    //   CREATE INDEX IF NOT EXISTS idx_TABLE_created ON TODO_table_name(created_at);
    // `,
    insertSQL: `
      INSERT INTO TODO_table_name (id, /* TODO: columns */, created_at)
      VALUES (@id, /* TODO: values */, @createdAt)
    `,
    mapToRow: (item: LLMOutput): Record<string, unknown> => ({
      id: uuidv4(),
      // TODO: map item fields to row columns
      createdAt: new Date().toISOString(),
    }),
  },

  // -------------------------------------------------------------------------
  // Phase 5: Output — Google Sheets
  // -------------------------------------------------------------------------
  output: {
    sheetTabName: "TODO", // optional, defaults to schema name
    sheetsColumns: [
      // TODO: Add column headers
      // "Date",
      // "Field1",
      // "Field2",
    ],
    mapToRow: (item: LLMOutput): (string | number | boolean)[] => {
      return [
        // TODO: map item fields to row values
        // new Date().toISOString(),
        // item.field1,
        // item.field2,
      ];
    },
  },
};

export default schema;