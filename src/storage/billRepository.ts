import { ParsedBill } from "../parsers/types";
import { AppDatabase } from "./db";

export interface BillCreateInput {
  bill: ParsedBill;
  dedupKey: string;
  rawEventId: number;
}

export interface BillRecord {
  id: number;
  dedup_key: string;
}

export class BillRepository {
  constructor(private readonly db: AppDatabase) {}

  existsByDedupKey(dedupKey: string): boolean {
    const row = this.db.prepare("SELECT id FROM bills WHERE dedup_key = ? LIMIT 1").get(dedupKey);
    return Boolean(row);
  }

  createIfNew(input: BillCreateInput): BillRecord | undefined {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO bills (
        bill_id,
        dedup_key,
        account,
        bet_time,
        sport,
        match_name,
        market,
        selection,
        odds,
        stake,
        potential_win,
        status,
        raw_event_id,
        sent_to_telegram
      )
      VALUES (
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        0
      )
    `);

    const result = stmt.run(
      input.bill.billId ?? null,
      input.dedupKey,
      input.bill.account ?? null,
      input.bill.betTime ?? null,
      input.bill.sport ?? null,
      input.bill.matchName ?? null,
      input.bill.market ?? null,
      input.bill.selection ?? null,
      input.bill.odds ?? null,
      input.bill.stake ?? null,
      input.bill.potentialWin ?? null,
      input.bill.status ?? null,
      input.rawEventId
    );

    if (result.changes === 0) {
      return undefined;
    }

    return {
      id: Number(result.lastInsertRowid),
      dedup_key: input.dedupKey
    };
  }

  markTelegramSent(id: number, messageId?: number): void {
    this.db
      .prepare("UPDATE bills SET sent_to_telegram = 1, telegram_message_id = ? WHERE id = ?")
      .run(messageId ?? null, id);
  }
}
