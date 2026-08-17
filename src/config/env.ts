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
  MAX_LLM_NEWS: z.coerce.number().int().positive().default(3), //30
  MAX_BRIEF_ROWS: z.coerce.number().int().positive().default(1), //10
  SQLITE_PATH: z.string().default("./data/radar.sqlite"),

  // Źródła — zapytania
  GDELT_MAX_RESULTS: z.coerce.number().int().positive().default(5), //250
  GDELT_QUERY: z.string().default(
    "Trump tariff China OR Trump Fed rate OR Elon Musk Tesla OR oil Middle East OR Trump China trade",
  ),
  GDELT_TIMESPAN: z.string().default("24h"),
  GOOGLE_NEWS_QUERIES: z.string().default(
    "Trump tariff China,Trump Federal Reserve,Elon Musk Tesla,Middle East oil,China trade war",
  ),

  // Domain — aktorzy i tematy do filtrowania (🔵 research topic)
  KEYWORD_ACTORS: z.string().default("Trump,Musk"),
  KEYWORD_THEMES: z.string().default(
    "tariffs,China,Fed,dollar,oil,Iran,crypto,Tesla,Dogecoin,OpenAI,xAI,AI",
  ),

  // Algorithmic tuning (🟡)
  GEMINI_MODEL: z.string().default("gemini-2.0-flash"),
  SOURCE_PRIORITY: z.string().default("gdelt=10,google_news_rss=5"),

  // Usage tracking
  ENABLE_USAGE_TRACKING: z
    .string()
    .default("true")
    .transform((v) => v === "true" || v === "1"),
  USAGE_WARN_AT_PERCENT: z.coerce.number().min(0).max(100).default(80),
  LLM_MONTHLY_BUDGET_USD: z.coerce.number().positive().default(10),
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
