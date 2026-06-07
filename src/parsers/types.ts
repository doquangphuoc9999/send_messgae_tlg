export interface RawBillEventInput {
  source: string;
  rawPayload?: unknown;
  rawText?: string;
  url?: string;
  eventType: string;
}

export interface ParsedBill {
  billId?: string;
  account?: string;
  betTime?: string;
  sport?: string;
  matchName?: string;
  market?: string;
  selection?: string;
  odds?: string;
  stake?: string;
  potentialWin?: string;
  status?: string;
  rawText?: string;
  rawPayload?: unknown;
  detectedAt: string;
}

export interface BillParseResult {
  bills: ParsedBill[];
  failed: boolean;
  reason?: string;
  rawText?: string;
  rawPayload?: unknown;
}
