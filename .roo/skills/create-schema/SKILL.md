---
name: create-schema
description: "Create a new research schema for the schema-agnostic pipeline. Use when the user wants to add a new research topic, create a schema, generate a schema file, or set up a new pipeline for a different domain (job listings, GPU prices, etc.)."
---

# Create a Research Schema

This skill guides you through creating a new [`SchemaDefinition`](../../src/core/schema.types.ts) for a research topic. Each schema is a single TypeScript file in [`schemas/`](../../schemas/) that the pipeline framework loads and runs.

The result is a complete, validated schema file that can be run with:

```bash
npm run morning <schema-name>
```

## Process

### 1. Interview the user

Before writing any code, gather the requirements by asking the user these questions. Do **not** skip or guess — each answer shapes a different part of the schema.

| Question | Maps to schema field |
|---|---|
| What is this research topic called? (short kebab-case name, e.g. `job-listings`, `gpu-prices`) | `name` |
| Give a one-line description of what this topic covers. | `description` |
| What data sources should it fetch from? (GDELT, Google News RSS, or a custom fetcher) | `fetchers` |
| What keywords should filter incoming news? (optional — if none, all news pass through) | `keywords` |
| How should news be scored/ranked? (optional — what makes a news item important for this topic?) | `scorer` |
| What structured data should the LLM extract from each news item? (list the fields with types) | `llm.outputSchema` |
| What system prompt should guide the LLM's classification? | `llm.systemPrompt` |
| Should the LLM output be transformed after extraction? (e.g. enrich with external data, change shape) | `transform` |
| What columns should appear in the Google Sheets output? | `output.sheetsColumns` |
| What SQL table structure should store the results? (what columns, types, indexes) | `storage` |

**Completion criterion:** All questions answered. If the user is unsure about a field, use sensible defaults (no keywords, no scorer, passthrough transform, simple storage table).

### 2. Design the LLM output schema (Zod)

Based on the user's answers, design a Zod schema for the LLM's JSON output. Follow these rules:

- Use `z.object({...})` with descriptive field names
- Use `z.enum([...])` for fields with a fixed set of values
- Use `z.string()`, `z.number()`, `z.boolean()` for primitive fields
- Use `z.union([z.number(), z.string()])` for fields that may come as either (LLMs are inconsistent)
- Every field should have `.min(1)` for strings or appropriate validation
- Export the inferred type: `type MyOutput = z.infer<typeof MyOutputSchema>`

**Example** (from [`morning-radar.ts`](../../schemas/morning-radar.ts)):

```typescript
const MySchema = z.object({
  title: z.string().min(1),
  company: z.string().min(1),
  salary: z.union([z.number(), z.string()]),
  isRemote: z.boolean(),
  skills: z.array(z.string()),
});
```

**Completion criterion:** A complete Zod schema that covers all fields the user specified.

### 3. Design the transformed type (if needed)

If the user wants post-LLM transformation, define the output interface:

```typescript
interface MyTransformedData {
  id: string;
  // ... fields
}
```

If no transform is needed, `TTransformed = TLLMOutput` (passthrough).

**Completion criterion:** Either a transform interface is defined, or the decision is to use passthrough.

### 4. Generate the schema file

Create the file at `schemas/<schema-name>.ts`. Use the template below, replacing every `TODO:` with the gathered requirements.

```typescript
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import type { SchemaDefinition } from "../src/core/schema.types.js";
import type { RawNewsItem } from "../src/data/models.js";
// TODO: Import fetchers as needed
// import { GdeltFetcher } from "../src/fetchers/gdelt.fetcher.js";
// import { GoogleNewsRssFetcher } from "../src/fetchers/google-news-rss.fetcher.js";

// ─────────────────────────────────────────────────────────────
// LLM Output Schema
// ─────────────────────────────────────────────────────────────

// TODO: Define your Zod schema here
const OutputSchema = z.object({
  // field1: z.string().min(1),
  // field2: z.number(),
});

type LLMOutput = z.infer<typeof OutputSchema>;

// ─────────────────────────────────────────────────────────────
// Transformed type (optional — remove if using passthrough)
// ─────────────────────────────────────────────────────────────

// TODO: Define transformed interface if needed
// interface TransformedData { ... }

// ─────────────────────────────────────────────────────────────
// Schema Definition
// ─────────────────────────────────────────────────────────────

const schema: SchemaDefinition<LLMOutput /* , TransformedData */> = {
  name: "TODO: schema-name",
  description: "TODO: one-line description",

  // ── Phase 1: Fetch ──────────────────────────────────────
  // TODO: Add fetchers
  fetchers: [
    // new GdeltFetcher(),
    // new GoogleNewsRssFetcher(),
  ],

  // ── Phase 2: Filter & Score (optional) ──────────────────
  // TODO: Add keywords or remove this field
  keywords: [
    // "keyword1", "keyword2",
  ],

  // TODO: Add scorer or remove this field
  // scorer: (item: RawNewsItem): number => { ... },

  // ── Phase 3: LLM Extraction ─────────────────────────────
  llm: {
    systemPrompt: "TODO: Write system prompt for the LLM",

    outputSchema: OutputSchema,

    // Optional: customize how the user prompt is built
    // buildUserPrompt: (news: RawNewsItem): string => { ... },
  },

  // ── Phase 3b: Transform (optional) ──────────────────────
  // TODO: Add transform or remove this field
  // transform: (data: LLMOutput, original: RawNewsItem): TransformedData => { ... },

  // ── Phase 4: Storage ────────────────────────────────────
  storage: {
    createTableSQL: `
      CREATE TABLE IF NOT EXISTS TODO_table_name (
        id TEXT PRIMARY KEY,
        // TODO: Add columns
        created_at TEXT NOT NULL
      );
    `,
    // Optional indexes
    // createIndexesSQL: `...`,
    insertSQL: `
      INSERT INTO TODO_table_name (id, /* TODO: columns */, created_at)
      VALUES (@id, /* TODO: values */, @createdAt)
    `,
    mapToRow: (item: LLMOutput /* or TransformedData */): Record<string, unknown> => ({
      id: uuidv4(),
      // TODO: map fields
      createdAt: new Date().toISOString(),
    }),
  },

  // ── Phase 5: Output ─────────────────────────────────────
  output: {
    sheetTabName: "TODO", // optional, defaults to schema name
    sheetsColumns: [
      // TODO: column headers
    ],
    mapToRow: (item: LLMOutput /* or TransformedData */): (string | number | boolean)[] => {
      return [
        // TODO: map fields to row values
      ];
    },
  },
};

export default schema;
```

**Completion criterion:** The file is created at `schemas/<schema-name>.ts` with all `TODO:` placeholders replaced.

### 5. Validate the schema

Run validation to ensure the schema compiles and passes runtime checks:

```bash
npx tsc --noEmit
npm run validate <schema-name>
```

Fix any TypeScript errors or validation failures.

**Completion criterion:** TypeScript compiles with zero errors, and `npm run validate <schema-name>` passes.

### 6. Run a test pipeline

Execute the pipeline for the new schema to verify end-to-end:

```bash
npm run morning <schema-name>
```

Check the output in SQLite (`./data/<schema-name>.db`) and Google Sheets.

**Completion criterion:** Pipeline runs successfully, data appears in the database and sheets.

## Reference

### SchemaDefinition interface

See [`src/core/schema.types.ts`](../../src/core/schema.types.ts) for the full interface definition.

### Existing schema example

See [`schemas/morning-radar.ts`](../../schemas/morning-radar.ts) for a complete, working schema with:
- Multiple fetchers (GDELT + Google News RSS)
- Keywords and custom scorer
- Complex Zod schema with enums
- Post-LLM transform that enriches data with asset mapping
- Full storage and output configuration

### Available fetchers

| Fetcher | Import | Description |
|---|---|---|
| `GdeltFetcher` | `../src/fetchers/gdelt.fetcher.js` | Fetches from GDELT Project API |
| `GoogleNewsRssFetcher` | `../src/fetchers/google-news-rss.fetcher.js` | Fetches from Google News RSS |

To create a custom fetcher, implement the [`Fetcher`](../../src/fetchers/types.ts) interface:

```typescript
import type { Fetcher } from "../src/fetchers/types.js";
import type { RawNewsItem } from "../src/data/models.js";

class MyFetcher implements Fetcher {
  async fetch(query: string): Promise<RawNewsItem[]> {
    // TODO: implement
  }
}
```

### CLI commands

| Command | Purpose |
|---|---|
| `npm run morning <schema-name>` | Run pipeline for a schema |
| `npm run validate <schema-name>` | Validate schema structure |
| `npm run list-schemas` | List all available schemas |
