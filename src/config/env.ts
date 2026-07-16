import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

/**
 * Zod schema for all environment variables.
 * Validated eagerly at startup — process exits with error if invalid.
 */
const envSchema = z.object({
  // LLM
  GEMINI_API_KEY: z.string().optional(),
  DEEPSEEK_API_KEY: z.string().optional(),
  LLM_PRIMARY_PROVIDER: z.enum(["gemini", "deepseek"]).default("gemini"),
  LLM_FALLBACK_PROVIDER: z.enum(["gemini", "deepseek"]).default("deepseek"),

  // DeepSeek / OpenRouter
  DEEPSEEK_BASE_URL: z.string().default("https://api.deepseek.com/v1"),
  DEEPSEEK_MODEL: z.string().default("deepseek-chat"),

  // Google Sheets
  GOOGLE_SHEETS_SPREADSHEET_ID: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional(),
  GOOGLE_PRIVATE_KEY: z.string().optional(),

  // Konfiguracja
  TIMEZONE: z.string().default("Europe/Warsaw"),
  CRON_SCHEDULE: z.string().default("0 7 * * 1-5"),
  MAX_LLM_NEWS: z.coerce.number().int().positive().default(30),
  MAX_BRIEF_ROWS: z.coerce.number().int().positive().default(10),
  SQLITE_PATH: z.string().default("./data/radar.sqlite"),

  // Źródła
  GDELT_MAX_RESULTS: z.coerce.number().int().positive().default(250),
  GOOGLE_NEWS_QUERIES: z.string().default(
    "Trump tariff,Trump China,Musk Tesla"
  ),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Parsed and validated environment variables.
 * Import this singleton instead of reading process.env directly.
 */
export const env: Env = (() => {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("❌ Invalid environment variables:");
    for (const issue of result.error.issues) {
      console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }
  return result.data;
})();
