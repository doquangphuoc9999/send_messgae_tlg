import { Logger } from "pino";
import { BrowserContext, Page } from "playwright";
import { loadConfig, validateRuntimeConfig } from "./config";
import { attachDomMonitor } from "./browser/domMonitor";
import { launchBrowser } from "./browser/launchBrowser";
import { attachNetworkMonitor } from "./browser/networkMonitor";
import { SessionWatcher } from "./browser/sessionWatcher";
import { BillService } from "./services/billService";
import { DedupService } from "./services/dedupService";
import { AlertService } from "./services/alertService";
import { HealthService } from "./services/healthService";
import { BillRepository } from "./storage/billRepository";
import { openDatabase } from "./storage/db";
import { runMigrations } from "./storage/migrations";
import { RawEventRepository } from "./storage/rawEventRepository";
import { SystemEventRepository } from "./storage/systemEventRepository";
import { TelegramClient } from "./telegram/telegramClient";
import { createLogger } from "./utils/logger";
import { sleep } from "./utils/time";

async function main(): Promise<void> {
  const config = loadConfig();
  const mode = process.argv.includes("--login") ? "login" : process.argv.includes("--healthcheck") ? "healthcheck" : "service";
  validateRuntimeConfig(config, mode);

  const logger = createLogger(config);
  const db = openDatabase(config);
  runMigrations(db);

  if (mode === "healthcheck") {
    db.prepare("SELECT 1").get();
    db.close();
    return;
  }

  const rawEvents = new RawEventRepository(db);
  const systemEvents = new SystemEventRepository(db);
  const telegram = new TelegramClient(config);
  const alerts = new AlertService(config, logger, systemEvents, telegram);
  const dedup = new DedupService();
  const bills = new BillRepository(db);
  const health = new HealthService(config, logger, rawEvents, alerts);
  const billService = new BillService(logger, rawEvents, bills, dedup, telegram, alerts, () => health.recordRawEvent());

  const abort = new AbortController();
  installErrorHandlers(logger, alerts);
  installShutdownHandlers(logger, abort, db, health);

  if (mode === "login") {
    await runLoginMode(config, logger, alerts, abort.signal);
    return;
  }

  health.start();
  await alerts.alert("info", "Service restarted", `Monitoring ${config.targetUrl}`);
  await runServiceMode(config, logger, alerts, billService, abort.signal);
}

async function runLoginMode(
  config: ReturnType<typeof loadConfig>,
  logger: Logger,
  alerts: AlertService,
  signal: AbortSignal
): Promise<void> {
  const watcher = new SessionWatcher(config, logger);
  const { context, page } = await launchBrowser(config);
  logger.info({ targetUrl: config.targetUrl, profile: config.browserProfilePath }, "Login mode started");

  try {
    const loggedIn = await watcher.waitForManualLogin(page, signal);
    if (!loggedIn) {
      return;
    }

    await alerts.alert("info", "Manual login detected", "Browser session is stored in the persistent profile.");

    while (!signal.aborted) {
      await sleep(1000);
    }
  } finally {
    await context.close();
  }
}

async function runServiceMode(
  config: ReturnType<typeof loadConfig>,
  logger: Logger,
  alerts: AlertService,
  billService: BillService,
  signal: AbortSignal
): Promise<void> {
  while (!signal.aborted) {
    let context: BrowserContext | undefined;
    const runAbort = new AbortController();

    try {
      const session = await launchBrowser(config);
      context = session.context;
      await startMonitoringPage(config, logger, alerts, billService, session.page, runAbort.signal);

      const disconnected = new Promise<void>((resolve) => {
        context?.browser()?.once("disconnected", () => resolve());
      });

      await Promise.race([disconnected, waitForAbort(signal)]);
      if (!signal.aborted) {
        await alerts.alert("error", "Browser crashed", "Restarting browser context.");
      }
    } catch (error) {
      if (!signal.aborted) {
        logger.error({ error }, "Browser monitor loop failed");
        await alerts.alert("error", "Website cannot be reached or browser failed", error instanceof Error ? error.message : String(error));
        await sleep(5000);
      }
    } finally {
      runAbort.abort();
      await context?.close().catch((error) => logger.warn({ error }, "Failed to close browser context"));
    }
  }
}

async function startMonitoringPage(
  config: ReturnType<typeof loadConfig>,
  logger: Logger,
  alerts: AlertService,
  billService: BillService,
  page: Page,
  signal: AbortSignal
): Promise<void> {
  const watcher = new SessionWatcher(config, logger);
  await watcher.gotoTarget(page);
  attachNetworkMonitor(config, logger, page, (event) => billService.handleRawEvent(event));
  await attachDomMonitor(logger, page, (event) => billService.handleRawEvent(event));

  void watcher.monitorSession(page, signal, {
    onLoginRequired: async (state) => {
      await alerts.alert(
        "warn",
        state.manualVerificationRequired ? "Manual verification required" : "Login required",
        state.reason ?? "The site appears to require manual action. Monitoring is paused until you log in manually."
      );
    },
    onSessionRestored: async () => {
      await alerts.alert("info", "Session restored", "Monitoring resumed.");
    }
  }).catch((error) => {
    logger.warn({ error }, "Session watcher stopped");
  });

  logger.info({ url: page.url() }, "Monitoring started");
}

function installErrorHandlers(logger: Logger, alerts: AlertService): void {
  process.on("unhandledRejection", (error) => {
    logger.error({ error }, "Unhandled rejection");
    alerts.alert("error", "Unhandled rejection", error instanceof Error ? error.message : String(error));
  });

  process.on("uncaughtException", (error) => {
    logger.error({ error }, "Uncaught exception");
    alerts.alert("error", "Uncaught exception", error.message);
  });
}

function installShutdownHandlers(
  logger: Logger,
  abort: AbortController,
  db: { close: () => void },
  health: HealthService
): void {
  const shutdown = async (signalName: string) => {
    if (abort.signal.aborted) {
      return;
    }
    logger.info({ signal: signalName }, "Graceful shutdown started");
    abort.abort();
    await health.stop();
    db.close();
    process.exitCode = 0;
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

function waitForAbort(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
