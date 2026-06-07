import { ParsedBill } from "../parsers/types";
import { sha256, stableStringify } from "../utils/hash";

export class DedupService {
  buildDedupKey(bill: ParsedBill): string {
    if (bill.billId) {
      return `bill:${bill.billId}`;
    }

    return `hash:${sha256(
      stableStringify({
        account: bill.account,
        betTime: bill.betTime,
        sport: bill.sport,
        matchName: bill.matchName,
        market: bill.market,
        selection: bill.selection,
        odds: bill.odds,
        stake: bill.stake,
        rawPayload: bill.rawPayload,
        rawText: bill.rawText
      })
    )}`;
  }
}
