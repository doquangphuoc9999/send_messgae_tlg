import { RawBillEventInput } from "../parsers/types";
import { nowIso } from "../utils/time";
import { AppDatabase } from "./db";

export interface RawEventRecord {
  id: number;
  source: string;
  raw_payload?: string;
  raw_text?: string;
  url?: string;
  event_type: string;
  created_at: string;
}

export class RawEventRepository {
  constructor(private readonly db: AppDatabase) {}

  create(input: RawBillEventInput): RawEventRecord {
    const createdAt = nowIso();
    const rawPayload = input.rawPayload === undefined ? undefined : safeJsonStringify(input.rawPayload);
    const stmt = this.db.prepare(`
      INSERT INTO raw_events (source, raw_payload, raw_text, url, event_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(input.source, rawPayload ?? null, input.rawText ?? null, input.url ?? null, input.eventType, createdAt);

    return {
      id: Number(result.lastInsertRowid),
      source: input.source,
      raw_payload: rawPayload,
      raw_text: input.rawText,
      url: input.url,
      event_type: input.eventType,
      created_at: createdAt
    };
  }

  getNewestCreatedAt(): string | undefined {
    const row = this.db.prepare("SELECT created_at FROM raw_events ORDER BY id DESC LIMIT 1").get() as
      | { created_at: string }
      | undefined;
    return row?.created_at;
  }
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
