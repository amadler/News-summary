import type Database from "better-sqlite3";

// ──────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────

export interface UsageRecord {
  service: string;
  operation: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  httpStatus?: number;
  error?: string;
  durationMs: number;
}

export interface TokenSummary {
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  requestCount: number;
}

// Koszt za 1K tokenów (USD)
const COST_PER_1K: Record<string, { input: number; output: number }> = {
  gemini: { input: 0.1, output: 0.4 },
  deepseek: { input: 0.27, output: 1.1 },
};

// ──────────────────────────────────────────────
// UsageTracker
// ──────────────────────────────────────────────

export class UsageTracker {
  constructor(
    private db: Database.Database,
    private enabled: boolean = true,
  ) {}

  /**
   * Zapisz pojedynczy rekord użycia API.
   */
  record(record: UsageRecord): void {
    if (!this.enabled) return;

    try {
      const stmt = this.db.prepare(`
        INSERT INTO usage_log (service, operation, prompt_tokens, completion_tokens, total_tokens, http_status, error, duration_ms, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run(
        record.service,
        record.operation,
        record.promptTokens ?? 0,
        record.completionTokens ?? 0,
        record.totalTokens ?? 0,
        record.httpStatus ?? null,
        record.error ?? null,
        record.durationMs,
        new Date().toISOString(),
      );
    } catch (err) {
      console.error(`[UsageTracker] Failed to record usage for ${record.service}:`, err);
    }
  }

  /**
   * Suma tokenów w ostatnim oknie czasowym (w minutach).
   */
  getTokenUsage(service: string, windowMinutes: number): TokenSummary {
    const cutoff = new Date(
      Date.now() - windowMinutes * 60 * 1000,
    ).toISOString();

    const row = this.db
      .prepare(
        `SELECT
          COALESCE(SUM(total_tokens), 0) AS totalTokens,
          COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
          COALESCE(SUM(completion_tokens), 0) AS completionTokens,
          COUNT(*) AS requestCount
         FROM usage_log
         WHERE service = ? AND created_at >= ?`,
      )
      .get(service, cutoff) as TokenSummary;

    return row;
  }

  /**
   * Liczba requestów w ostatnim oknie czasowym.
   */
  getRequestCount(service: string, windowMinutes: number): number {
    const cutoff = new Date(
      Date.now() - windowMinutes * 60 * 1000,
    ).toISOString();

    const row = this.db
      .prepare(
        "SELECT COUNT(*) AS count FROM usage_log WHERE service = ? AND created_at >= ?",
      )
      .get(service, cutoff) as { count: number };

    return row.count;
  }

  /**
   * Czy osiągnięto miękki limit (domyślnie 80%)?
   */
  isNearLimit(
    service: string,
    maxRPM: number,
    thresholdPercent: number = 80,
  ): boolean {
    const rpm = this.getRequestCount(service, 1);
    return rpm >= maxRPM * (thresholdPercent / 100);
  }

  /**
   * Oszacuj koszt dla usługi (w USD) na podstawie tokenów z ostatnich 24h.
   */
  estimateCost(service: string): number {
    const usage = this.getTokenUsage(service, 24 * 60);
    const rates = COST_PER_1K[service];
    if (!rates) return 0;

    const inputCost = (usage.promptTokens / 1000) * rates.input;
    const outputCost = (usage.completionTokens / 1000) * rates.output;
    return inputCost + outputCost;
  }

  /**
   * Wyświetl podsumowanie na koniec pipeline'u.
   */
  printSummary(): void {
    const services = ["gemini", "deepseek", "gdelt", "google_news_rss", "google_sheets"];

    console.log("\n📊 Usage Summary (last 24h):");
    console.log("─".repeat(80));

    let totalCost = 0;

    for (const service of services) {
      const count = this.getRequestCount(service, 24 * 60);
      if (count === 0) continue;

      const tokens = this.getTokenUsage(service, 24 * 60);
      const cost = this.estimateCost(service);
      totalCost += cost;

      console.log(
        `  ${service.padEnd(18)} ${String(count).padStart(4)} requests | ` +
          `prompt: ${String(tokens.promptTokens).padStart(8)} | ` +
          `completion: ${String(tokens.completionTokens).padStart(8)} | ` +
          `total: ${String(tokens.totalTokens).padStart(8)} | ` +
          `cost: $${cost.toFixed(4)}`,
      );
    }

    console.log("─".repeat(80));
    console.log(`  Total estimated cost: $${totalCost.toFixed(4)}`);
    console.log("");
  }
}