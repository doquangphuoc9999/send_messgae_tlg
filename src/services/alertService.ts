import { Logger } from "pino";
import { AppConfig } from "../config";
import { SystemEventRepository } from "../storage/systemEventRepository";
import { TelegramClient } from "../telegram/telegramClient";
import { formatAlertMessage } from "../telegram/formatMessage";

export class AlertService {
  private parserFailureCount = 0;
  private readonly cooldowns = new Map<string, number>();

  constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger,
    private readonly systemEvents: SystemEventRepository,
    private readonly telegram: TelegramClient
  ) {}

  async alert(level: "info" | "warn" | "error", title: string, detail?: string, metadata?: unknown): Promise<void> {
    this.systemEvents.create(level, title, metadata ?? detail);
    this.logger[level]({ metadata }, detail ? `${title}: ${detail}` : title);

    if (!this.telegram.isConfigured()) {
      return;
    }

    try {
      await this.telegram.sendMessage(formatAlertMessage(title, detail));
    } catch (error) {
      this.systemEvents.create("error", "Telegram send failed", { title, error: errorToString(error) });
      this.logger.error({ error }, "Telegram send failed");
    }
  }

  async alertWithCooldown(
    key: string,
    cooldownMs: number,
    level: "info" | "warn" | "error",
    title: string,
    detail?: string,
    metadata?: unknown
  ): Promise<void> {
    const now = Date.now();
    const lastSent = this.cooldowns.get(key) ?? 0;
    if (now - lastSent < cooldownMs) {
      return;
    }
    this.cooldowns.set(key, now);
    await this.alert(level, title, detail, metadata);
  }

  async recordParserFailure(): Promise<void> {
    this.parserFailureCount += 1;
    if (this.parserFailureCount >= this.config.parserFailureAlertThreshold) {
      await this.alert(
        "warn",
        "Parser fails repeatedly",
        `${this.parserFailureCount} parser failures have occurred since the last successful parse.`
      );
    }
  }

  resetParserFailures(): void {
    this.parserFailureCount = 0;
  }
}

function errorToString(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
