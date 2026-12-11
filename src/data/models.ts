import { z } from "zod";

// ============================================================
// RawNewsItem — jedyny typ używany przez core pipeline
// ============================================================

export const RawNewsItemSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  title: z.string().min(1),
  url: z.string().url(),
  publishedAt: z.string().min(1),
  snippet: z.string().optional(),
  query: z.string().min(1),
  fetchedAt: z.string().min(1),
});
export type RawNewsItem = z.infer<typeof RawNewsItemSchema>;

// ============================================================
// Processing status — używany przez storage
// ============================================================

export const ProcessingStatusSchema = z.enum([
  "pending",
  "scored",
  "classified",
  "mapped",
  "error",
]);
export type ProcessingStatus = z.infer<typeof ProcessingStatusSchema>;