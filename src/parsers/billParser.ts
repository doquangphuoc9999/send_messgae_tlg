import { nowIso } from "../utils/time";
import { fieldKeyAliases, regexRules, strongBillSignalKeywords, weakBillSignalKeywords } from "./rules";
import { BillParseResult, ParsedBill } from "./types";

const MIN_EXTRACTED_FIELDS = 2;

export function maybeContainsBillData(rawText: string): boolean {
  const normalized = rawText.toLowerCase();
  const strongMatches = countSignalMatches(normalized, strongBillSignalKeywords);
  if (strongMatches > 0) {
    return true;
  }

  return countSignalMatches(normalized, weakBillSignalKeywords) >= 2;
}

export function parseBillEvent(rawPayload?: unknown, rawText?: string): BillParseResult {
  const text = rawText ?? payloadToText(rawPayload);
  const payload = rawPayload ?? tryParseJson(text);

  if (!maybeContainsBillData(text)) {
    return {
      bills: [],
      failed: false,
      reason: "No bill keywords detected",
      rawText: text,
      rawPayload: payload
    };
  }

  const jsonBills = payload !== undefined ? extractBillsFromJson(payload, text) : [];
  const textBill = extractBillFromText(text, payload);
  const bills = jsonBills.length > 0 ? jsonBills : textBill ? [textBill] : [];

  if (bills.length === 0) {
    return {
      bills: [],
      failed: true,
      reason: "Bill-like event found, but no supported fields could be extracted",
      rawText: text,
      rawPayload: payload
    };
  }

  return {
    bills,
    failed: false,
    rawText: text,
    rawPayload: payload
  };
}

function extractBillsFromJson(payload: unknown, fallbackText: string): ParsedBill[] {
  const candidates = findCandidateObjects(payload);
  return candidates
    .map((candidate) => buildBillFromObject(candidate, fallbackText))
    .filter((bill): bill is ParsedBill => bill !== null);
}

function findCandidateObjects(value: unknown): Record<string, unknown>[] {
  const results: Record<string, unknown>[] = [];

  function visit(node: unknown): void {
    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item);
      }
      return;
    }

    if (!node || typeof node !== "object") {
      return;
    }

    const record = node as Record<string, unknown>;
    const flat = flattenObject(record);
    const haystack = `${Object.keys(flat).join(" ")} ${Object.values(flat).join(" ")}`.toLowerCase();
    const hasSignal = maybeContainsBillData(haystack);
    const extractedFieldCount = Object.keys(extractFieldsFromFlatObject(flat)).length;

    if (hasSignal && extractedFieldCount >= MIN_EXTRACTED_FIELDS) {
      results.push(record);
    }

    for (const child of Object.values(record)) {
      visit(child);
    }
  }

  visit(value);
  return dedupeObjects(results);
}

function buildBillFromObject(candidate: Record<string, unknown>, fallbackText: string): ParsedBill | null {
  const fields = extractFieldsFromFlatObject(flattenObject(candidate));
  if (!hasEnoughBillFields(fields)) {
    return null;
  }

  return {
    ...fields,
    rawPayload: candidate,
    rawText: fallbackText.slice(0, 8000),
    detectedAt: nowIso()
  };
}

function extractFieldsFromFlatObject(flat: Record<string, unknown>): Partial<ParsedBill> {
  const normalizedEntries = Object.entries(flat).map(([key, value]) => ({
    originalKey: key,
    normalizedKey: normalizeKey(key),
    value
  }));

  const fields: Partial<ParsedBill> = {};

  for (const [fieldName, aliases] of Object.entries(fieldKeyAliases)) {
    const match = normalizedEntries.find((entry) =>
      aliases.some((alias) => entry.normalizedKey.endsWith(normalizeKey(alias)) || entry.normalizedKey === normalizeKey(alias))
    );

    if (match && match.value !== undefined && match.value !== null && match.value !== "") {
      fields[fieldName as keyof ParsedBill] = String(match.value).trim() as never;
    }
  }

  return fields;
}

function extractBillFromText(text: string, rawPayload?: unknown): ParsedBill | null {
  const fields: Partial<ParsedBill> = {};

  for (const [fieldName, patterns] of Object.entries(regexRules)) {
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match?.[1]) {
        fields[fieldName as keyof ParsedBill] = match[1].trim() as never;
        break;
      }
    }
  }

  if (!hasEnoughBillFields(fields)) {
    return null;
  }

  return {
    ...fields,
    rawText: text.slice(0, 8000),
    rawPayload,
    detectedAt: nowIso()
  };
}

function hasEnoughBillFields(fields: Partial<ParsedBill>): boolean {
  const fieldCount = Object.keys(fields).length;
  if (fieldCount < MIN_EXTRACTED_FIELDS) {
    return false;
  }

  const hasTransactionField = Boolean(fields.stake || fields.billId || fields.potentialWin || (fields.odds && fields.selection));
  const hasBetContext = Boolean(fields.matchName || fields.market || fields.selection || fields.account || fields.betTime || fields.sport);

  return hasTransactionField && hasBetContext;
}

function flattenObject(value: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const output: Record<string, unknown> = {};

  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (Array.isArray(child)) {
      output[path] = child
        .map((item) => (typeof item === "object" ? payloadToText(item) : String(item)))
        .join(" | ");
      continue;
    }
    if (child && typeof child === "object") {
      Object.assign(output, flattenObject(child as Record<string, unknown>, path));
      continue;
    }
    output[path] = child;
  }

  return output;
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function dedupeObjects(values: Record<string, unknown>[]): Record<string, unknown>[] {
  const seen = new Set<string>();
  const output: Record<string, unknown>[] = [];
  for (const value of values) {
    const key = payloadToText(value);
    if (!seen.has(key)) {
      seen.add(key);
      output.push(value);
    }
  }
  return output;
}

function tryParseJson(text: string): unknown | undefined {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function countSignalMatches(text: string, keywords: string[]): number {
  return keywords.filter((keyword) => signalKeywordPattern(keyword).test(text)).length;
}

function signalKeywordPattern(keyword: string): RegExp {
  return new RegExp(`(^|[^a-z0-9])${escapeRegex(keyword)}($|[^a-z0-9])`, "i");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function payloadToText(payload: unknown): string {
  if (payload === undefined) {
    return "";
  }
  if (typeof payload === "string") {
    return payload;
  }
  try {
    return JSON.stringify(payload);
  } catch {
    return String(payload);
  }
}
