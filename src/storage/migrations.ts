import { AppDatabase } from "./db";

export function runMigrations(db: AppDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS raw_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      raw_payload TEXT,
      raw_text TEXT,
      url TEXT,
      event_type TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id TEXT,
      dedup_key TEXT NOT NULL UNIQUE,
      account TEXT,
      bet_time TEXT,
      sport TEXT,
      match_name TEXT,
      market TEXT,
      selection TEXT,
      odds TEXT,
      stake TEXT,
      potential_win TEXT,
      status TEXT,
      raw_event_id INTEGER NOT NULL,
      sent_to_telegram INTEGER NOT NULL DEFAULT 0,
      telegram_message_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY(raw_event_id) REFERENCES raw_events(id)
    );

    CREATE TABLE IF NOT EXISTS system_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_raw_events_created_at ON raw_events(created_at);
    CREATE INDEX IF NOT EXISTS idx_bills_created_at ON bills(created_at);
    CREATE INDEX IF NOT EXISTS idx_bills_dedup_key ON bills(dedup_key);
    CREATE INDEX IF NOT EXISTS idx_system_events_created_at ON system_events(created_at);
  `);
}
