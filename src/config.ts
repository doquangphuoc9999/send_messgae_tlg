import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

export interface AppConfig {
  telegramBotToken: string;
  telegramChatId: string;
  targetUrl: string;
  browserHeadless: boolean;
  browserChannel?: string;
  browserNoSandbox: boolean;
  databasePath: string;
  browserProfilePath: string;
  heartbeatIntervalSeconds: number;
  noEventAlertMinutes: number;
  logLevel: string;
  logFilePath?: string;
  healthPort: number;
  browserRemoteDebuggingPort?: number;
  parserFailureAlertThreshold: number;
  telegramRetryAttempts: number;
  telegramRetryDelayMs: number;
  rawEventMaxBytes: number;
}

function readString(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}

function readNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function readBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }
  return ["1", "true", "yes", "y"].includes(raw.toLowerCase());
}

function resolveFromCwd(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(process.cwd(), value);
}

export function loadConfig(): AppConfig {
  const remoteDebuggingPort = readNumber("BROWSER_REMOTE_DEBUGGING_PORT", 9222);

  return {
    telegramBotToken: readString("TELEGRAM_BOT_TOKEN"),
    telegramChatId: readString("TELEGRAM_CHAT_ID"),
    targetUrl: readString("TARGET_URL", "https://8xbet345.com"),
    browserHeadless: readBoolean("BROWSER_HEADLESS", false),
    browserChannel: readString("BROWSER_CHANNEL") || undefined,
    browserNoSandbox: readBoolean("BROWSER_NO_SANDBOX", process.platform === "linux"),
    databasePath: resolveFromCwd(readString("DATABASE_PATH", "./data/app.db")),
    browserProfilePath: resolveFromCwd(readString("BROWSER_PROFILE_PATH", "./browser-profile")),
    heartbeatIntervalSeconds: readNumber("HEARTBEAT_INTERVAL_SECONDS", 60),
    noEventAlertMinutes: readNumber("NO_EVENT_ALERT_MINUTES", 30),
    logLevel: readString("LOG_LEVEL", "info"),
    logFilePath: readString("LOG_FILE_PATH") ? resolveFromCwd(readString("LOG_FILE_PATH")) : undefined,
    healthPort: readNumber("HEALTH_PORT", 3000),
    browserRemoteDebuggingPort: remoteDebuggingPort > 0 ? remoteDebuggingPort : undefined,
    parserFailureAlertThreshold: readNumber("PARSER_FAILURE_ALERT_THRESHOLD", 3),
    telegramRetryAttempts: readNumber("TELEGRAM_RETRY_ATTEMPTS", 3),
    telegramRetryDelayMs: readNumber("TELEGRAM_RETRY_DELAY_MS", 1500),
    rawEventMaxBytes: readNumber("RAW_EVENT_MAX_BYTES", 1024 * 1024)
  };
}

export function validateRuntimeConfig(config: AppConfig, mode: "service" | "login" | "healthcheck"): void {
  if (mode !== "service") {
    return;
  }

  const missing = [];
  if (!config.telegramBotToken) {
    missing.push("TELEGRAM_BOT_TOKEN");
  }
  if (!config.telegramChatId) {
    missing.push("TELEGRAM_CHAT_ID");
  }

  if (missing.length > 0) {
    throw new Error(`Missing required configuration: ${missing.join(", ")}`);
  }
}
