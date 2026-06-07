import { Logger } from "pino";
import { RawBillEventInput } from "../parsers/types";
import { parseBillEvent } from "../parsers/billParser";
import { BillRepository } from "../storage/billRepository";
import { RawEventRepository } from "../storage/rawEventRepository";
import { TelegramClient } from "../telegram/telegramClient";
import { formatBillMessage, formatParseFailedMessage } from "../telegram/formatMessage";
import { DedupService } from "./dedupService";
import { AlertService } from "./alertService";

export class BillService {
  constructor(
    private readonly logger: Logger,
    private readonly rawEvents: RawEventRepository,
    private readonly bills: BillRepository,
    private readonly dedup: DedupService,
    private readonly telegram: TelegramClient,
    private readonly alerts: AlertService,
    private readonly onRawEvent?: () => void
  ) {}

  async handleRawEvent(input: RawBillEventInput): Promise<void> {
    const rawEvent = this.rawEvents.create(input);
    this.onRawEvent?.();
    this.logger.debug({ rawEventId: rawEvent.id, source: input.source, eventType: input.eventType }, "Raw event stored");

    const result = parseBillEvent(input.rawPayload, input.rawText);
    if (result.bills.length === 0) {
      if (result.failed) {
        await this.alerts.recordParserFailure();
        await this.alerts.alert("warn", formatParseFailedMessage(result.rawText, result.rawPayload), undefined, {
          rawEventId: rawEvent.id,
          reason: result.reason
        });
      }
      return;
    }

    this.alerts.resetParserFailures();

    for (const bill of result.bills) {
      const dedupKey = this.dedup.buildDedupKey(bill);
      const created = this.bills.createIfNew({
        bill,
        dedupKey,
        rawEventId: rawEvent.id
      });

      if (!created) {
        this.logger.debug({ dedupKey, rawEventId: rawEvent.id }, "Duplicate bill ignored");
        continue;
      }

      try {
        const messageId = await this.telegram.sendMessage(formatBillMessage(bill));
        this.bills.markTelegramSent(created.id, messageId);
        this.logger.info({ billId: created.id, dedupKey, telegramMessageId: messageId }, "Bill sent to Telegram");
      } catch (error) {
        this.logger.error({ error, billId: created.id, dedupKey }, "Telegram send failed for bill");
        await this.alerts.alert("error", "Telegram send fails", error instanceof Error ? error.message : String(error), {
          billId: created.id,
          dedupKey
        });
      }
    }
  }
}
