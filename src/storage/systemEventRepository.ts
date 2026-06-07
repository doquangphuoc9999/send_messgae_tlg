import { nowIso } from "../utils/time";
import { AppDatabase } from "./db";

export class SystemEventRepository {
  constructor(private readonly db: AppDatabase) {}

  create(level: string, message: string, metadata?: unknown): void {
    this.db
      .prepare(`
        INSERT INTO system_events (level, message, metadata, created_at)
        VALUES (?, ?, ?, ?)
      `)
      .run(level, message, metadata === undefined ? null : safeJsonStringify(metadata), nowIso());
  }
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
