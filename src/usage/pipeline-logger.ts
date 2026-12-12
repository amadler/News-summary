import type Database from "better-sqlite3";
import crypto from "node:crypto";

// ──────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────

export type LogLevel = "info" | "warn" | "error";

export interface LogEntry {
  runId: string;
  stepName: string;
  level: LogLevel;
  message: string;
  newsId?: string;
  errorType?: string;
  stackTrace?: string;
}

export interface ErrorSummaryItem {
  stepName: string;
  count: number;
}

// ──────────────────────────────────────────────
// PipelineLogger
// ──────────────────────────────────────────────

export class PipelineLogger {
  public readonly runId: string;

  constructor(private db: Database.Database) {
    this.runId = crypto.randomUUID();
  }

  /**
   * Zapisz wpis logu do SQLite i wyświetl w konsoli.
   */
  log(entry: Omit<LogEntry, "runId">): void {
    const now = new Date().toISOString();
    const prefix = `[${this.runId.slice(0, 8)}]`;

    // Console output
    const logFn = getLogFunction(entry.level);

    const newsTag = entry.newsId ? ` [news:${entry.newsId.slice(0, 8)}]` : "";
    logFn(`${prefix} ${entry.level.toUpperCase()} ${entry.stepName}${newsTag}: ${entry.message}`);

    // SQLite insert
    try {
      const stmt = this.db.prepare(`
        INSERT INTO pipeline_log (run_id, step_name, level, message, news_id, error_type, stack_trace, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run(
        this.runId,
        entry.stepName,
        entry.level,
        entry.message,
        entry.newsId ?? null,
        entry.errorType ?? null,
        entry.stackTrace ?? null,
        now,
      );
    } catch (err) {
      console.error(`${prefix} Failed to write pipeline_log:`, err);
    }
  }

  info(stepName: string, message: string, meta?: { newsId?: string }): void {
    this.log({ stepName, level: "info", message, ...meta });
  }

  warn(stepName: string, message: string, meta?: { newsId?: string }): void {
    this.log({ stepName, level: "warn", message, ...meta });
  }

  error(
    stepName: string,
    message: string,
    meta?: { newsId?: string; errorType?: string; stackTrace?: string },
  ): void {
    this.log({ stepName, level: "error", message, ...meta });
  }

  /**
   * Pobierz błędy z konkretnego uruchomienia.
   */
  getRunErrors(runId: string): LogEntry[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM pipeline_log WHERE run_id = ? AND level = 'error' ORDER BY created_at",
      )
      .all(runId) as Array<Record<string, unknown>>;

    return rows.map(mapRowToLogEntry);
  }

  /**
   * Pobierz statystyki błędów (ile błędów na krok).
   */
  getErrorSummary(runId: string): ErrorSummaryItem[] {
    return this.db
      .prepare(
        `SELECT step_name AS stepName, COUNT(*) AS count
         FROM pipeline_log
         WHERE run_id = ? AND level = 'error'
         GROUP BY step_name
         ORDER BY count DESC`,
      )
      .all(runId) as ErrorSummaryItem[];
  }

  /**
   * Wyświetl podsumowanie błędów na koniec pipeline'u.
   */
  printErrorSummary(): void {
    const errors = this.getErrorSummary(this.runId);
    if (errors.length === 0) {
      console.log(`✅ [${this.runId.slice(0, 8)}] No errors in this run`);
    } else {
      const total = errors.reduce((a, b) => a + b.count, 0);
      console.error(`❌ [${this.runId.slice(0, 8)}] Errors (${total} total):`);
      for (const e of errors) {
        console.error(`  - ${e.stepName}: ${e.count} error(s)`);
      }
    }
  }
}

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

function getLogFunction(level: LogLevel): typeof console.log {
  if (level === "error") return console.error;
  if (level === "warn") return console.warn;
  return console.log;
}

function mapRowToLogEntry(row: Record<string, unknown>): LogEntry {
  return {
    runId: row.run_id as string,
    stepName: row.step_name as string,
    level: row.level as LogLevel,
    message: row.message as string,
    newsId: (row.news_id as string) ?? undefined,
    errorType: (row.error_type as string) ?? undefined,
    stackTrace: (row.stack_trace as string) ?? undefined,
  };
}
