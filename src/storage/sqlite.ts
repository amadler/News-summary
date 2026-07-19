import Database from "better-sqlite3";
import path from "node:path";
import { env } from "../config/env.js";

/**
 * Inicjalizuje bazę SQLite, tworzy tabele i indeksy.
 * Zwraca instancję Database.
 */
export function initDatabase(): Database.Database {
  const dbPath = path.resolve(env.SQLITE_PATH);
  const db = new Database(dbPath);

  // Włącz WAL mode dla lepszej wydajności przy odczytach
  db.pragma("journal_mode = WAL");

  // ──────────────────────────────────────────────
  // Tabela: raw_news
  // ──────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS raw_news (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      source TEXT NOT NULL,
      published_at TEXT NOT NULL,
      snippet TEXT,
      fetched_at TEXT NOT NULL,
      prefilter_score INTEGER DEFAULT 0,
      processing_status TEXT DEFAULT 'pending'
    );
  `);

  // ──────────────────────────────────────────────
  // Tabela: radar_signals
  // ──────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS radar_signals (
      id TEXT PRIMARY KEY,
      raw_news_id TEXT NOT NULL,
      classification_json TEXT NOT NULL,
      impacts_json TEXT,
      rule_match_type TEXT,
      matched_rule_id TEXT,
      signal_score REAL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (raw_news_id) REFERENCES raw_news(id)
    );
  `);

  // ──────────────────────────────────────────────
  // Tabela: pipeline_log
  // ──────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS pipeline_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      step_name TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT 'info',
      message TEXT NOT NULL,
      news_id TEXT,
      error_type TEXT,
      stack_trace TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // ──────────────────────────────────────────────
  // Tabela: usage_log
  // ──────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS usage_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service TEXT NOT NULL,
      operation TEXT NOT NULL,
      prompt_tokens INTEGER DEFAULT 0,
      completion_tokens INTEGER DEFAULT 0,
      total_tokens INTEGER DEFAULT 0,
      http_status INTEGER,
      error TEXT,
      duration_ms INTEGER,
      created_at TEXT NOT NULL
    );
  `);

  // ──────────────────────────────────────────────
  // Indeksy
  // ──────────────────────────────────────────────
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_raw_news_url ON raw_news(url);
    CREATE INDEX IF NOT EXISTS idx_raw_news_status ON raw_news(processing_status);
    CREATE INDEX IF NOT EXISTS idx_radar_signals_created ON radar_signals(created_at);
    CREATE INDEX IF NOT EXISTS idx_pipeline_log_run ON pipeline_log(run_id);
    CREATE INDEX IF NOT EXISTS idx_pipeline_log_step ON pipeline_log(step_name);
    CREATE INDEX IF NOT EXISTS idx_pipeline_log_level ON pipeline_log(level);
    CREATE INDEX IF NOT EXISTS idx_usage_log_service ON usage_log(service);
    CREATE INDEX IF NOT EXISTS idx_usage_log_created ON usage_log(created_at);
  `);

  console.log(`✅ SQLite initialized at ${dbPath}`);
  return db;
}
