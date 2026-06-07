import { ParsedBill } from "../parsers/types";

export function formatBillMessage(bill: ParsedBill): string {
  return [
    "New Betting Bill",
    "",
    `Account: ${valueOrDash(bill.account)}`,
    `Time: ${valueOrDash(bill.betTime)}`,
    `Sport/Game: ${valueOrDash(bill.sport)}`,
    `Match/Event: ${valueOrDash(bill.matchName)}`,
    `Market: ${valueOrDash(bill.market)}`,
    `Selection: ${valueOrDash(bill.selection)}`,
    `Odds: ${valueOrDash(bill.odds)}`,
    `Stake: ${valueOrDash(bill.stake)}`,
    `Potential Win: ${valueOrDash(bill.potentialWin)}`,
    `Status: ${valueOrDash(bill.status)}`,
    `Bill ID: ${valueOrDash(bill.billId)}`,
    `Detected At: ${bill.detectedAt}`
  ].join("\n");
}

export function formatParseFailedMessage(rawText?: string, rawPayload?: unknown): string {
  const raw = rawText || compactJson(rawPayload) || "(empty)";
  return ["Parse Failed", "Raw message/payload:", truncate(raw, 3200)].join("\n");
}

export function formatAlertMessage(title: string, detail?: string): string {
  return detail ? `${title}\n${truncate(detail, 3200)}` : title;
}

function valueOrDash(value?: string): string {
  return value && value.trim() ? value.trim() : "-";
}

function compactJson(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function truncate(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength)}...`;
}
