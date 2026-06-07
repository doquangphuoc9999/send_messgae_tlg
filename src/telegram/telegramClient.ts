import axios, { AxiosError } from "axios";
import { AppConfig, loadConfig } from "../config";
import { sleep } from "../utils/time";

interface TelegramSendResponse {
  ok: boolean;
  result?: {
    message_id?: number;
  };
  description?: string;
}

interface TelegramErrorResponse {
  ok?: boolean;
  description?: string;
  error_code?: number;
}

export class TelegramApiError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "MISSING_BOT_TOKEN"
      | "MISSING_CHAT_ID"
      | "INVALID_BOT_TOKEN"
      | "INVALID_CHAT_ID"
      | "PRIVATE_CHAT_NOT_STARTED"
      | "TELEGRAM_API_ERROR"
  ) {
    super(message);
    this.name = "TelegramApiError";
  }
}

export class TelegramClient {
  constructor(private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.telegramBotToken && this.config.telegramChatId);
  }

  async sendMessage(text: string): Promise<number | undefined> {
    if (!this.config.telegramBotToken) {
      throw new TelegramApiError("Missing TELEGRAM_BOT_TOKEN in environment variables.", "MISSING_BOT_TOKEN");
    }
    if (!this.config.telegramChatId) {
      throw new TelegramApiError("Missing TELEGRAM_CHAT_ID in environment variables.", "MISSING_CHAT_ID");
    }

    let lastError: unknown;
    for (let attempt = 1; attempt <= this.config.telegramRetryAttempts; attempt += 1) {
      try {
        const response = await axios.post<TelegramSendResponse>(
          `https://api.telegram.org/bot${this.config.telegramBotToken}/sendMessage`,
          {
            chat_id: this.config.telegramChatId,
            text,
            disable_web_page_preview: true
          },
          {
            headers: {
              "Content-Type": "application/json"
            },
            timeout: 15_000,
            validateStatus: () => true
          }
        );

        if (response.status >= 400 || !response.data.ok) {
          throw buildTelegramError(response.status, response.data.description);
        }

        return response.data.result?.message_id;
      } catch (error) {
        lastError = normalizeTelegramError(error);
        if (lastError instanceof TelegramApiError && lastError.code !== "TELEGRAM_API_ERROR") {
          throw lastError;
        }
        if (attempt < this.config.telegramRetryAttempts) {
          await sleep(this.config.telegramRetryDelayMs * attempt);
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}

export async function sendTelegramMessage(message: string): Promise<number | undefined> {
  const client = new TelegramClient(loadConfig());
  return client.sendMessage(message);
}

function normalizeTelegramError(error: unknown): Error {
  if (error instanceof TelegramApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    return buildAxiosTelegramError(error);
  }

  return error instanceof Error ? error : new Error(String(error));
}

function buildAxiosTelegramError(error: AxiosError<TelegramErrorResponse>): Error {
  const status = error.response?.status;
  const description = error.response?.data?.description;

  if (status) {
    return buildTelegramError(status, description);
  }

  return new TelegramApiError(
    "Telegram API request failed. Check internet connection and outbound HTTPS access to api.telegram.org.",
    "TELEGRAM_API_ERROR"
  );
}

function buildTelegramError(status: number, description?: string): TelegramApiError {
  const normalized = (description ?? "").toLowerCase();

  if (status === 401 || normalized.includes("unauthorized")) {
    return new TelegramApiError("Bot token is invalid. Check TELEGRAM_BOT_TOKEN.", "INVALID_BOT_TOKEN");
  }

  if (normalized.includes("chat not found")) {
    return new TelegramApiError(
      "Chat ID is invalid or the private user has not sent /start to the bot. If TELEGRAM_CHAT_ID is a private user, ask them to send /start, then call getUpdates and use result.message.chat.id.",
      "PRIVATE_CHAT_NOT_STARTED"
    );
  }

  if (normalized.includes("bot was blocked by the user")) {
    return new TelegramApiError(
      "The private user has blocked the bot or has not started it. Ask the user to send /start to the bot, then retry.",
      "PRIVATE_CHAT_NOT_STARTED"
    );
  }

  if (status === 400) {
    return new TelegramApiError(
      `Chat ID is invalid or Telegram rejected the request.${description ? ` ${description}` : ""}`,
      "INVALID_CHAT_ID"
    );
  }

  return new TelegramApiError(description || `Telegram API returned HTTP ${status}.`, "TELEGRAM_API_ERROR");
}
