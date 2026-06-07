import http from "node:http";
import { Logger } from "pino";
import { AppConfig } from "../config";
import { RawEventRepository } from "../storage/rawEventRepository";
import { minutesToMs, nowIso, secondsToMs } from "../utils/time";
import { AlertService } from "./alertService";

export class HealthService {
  private lastHeartbeatAt = Date.now();
  private lastRawEventAt = Date.now();
  private heartbeatTimer?: NodeJS.Timeout;
  private server?: http.Server;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger,
    private readonly rawEvents: RawEventRepository,
    private readonly alerts: AlertService
  ) {}

  start(): void {
    this.startHttpServer();
    this.heartbeatTimer = setInterval(() => {
      this.lastHeartbeatAt = Date.now();
      this.checkNoEventWindow();
      this.logger.debug({ heartbeatAt: nowIso() }, "Heartbeat");
    }, secondsToMs(this.config.heartbeatIntervalSeconds));
  }

  recordRawEvent(): void {
    this.lastRawEventAt = Date.now();
  }

  async stop(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }
    if (this.server) {
      await new Promise<void>((resolve) => this.server?.close(() => resolve()));
    }
  }

  getStatus(): Record<string, unknown> {
    return {
      ok: true,
      lastHeartbeatAt: new Date(this.lastHeartbeatAt).toISOString(),
      lastRawEventAt: new Date(this.lastRawEventAt).toISOString(),
      newestStoredRawEventAt: this.rawEvents.getNewestCreatedAt()
    };
  }

  private startHttpServer(): void {
    this.server = http.createServer((req, res) => {
      if (req.url !== "/health") {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(this.getStatus()));
    });

    this.server.listen(this.config.healthPort, "0.0.0.0", () => {
      this.logger.info({ port: this.config.healthPort }, "Health server started");
    });
  }

  private checkNoEventWindow(): void {
    const thresholdMs = minutesToMs(this.config.noEventAlertMinutes);
    const ageMs = Date.now() - this.lastRawEventAt;
    if (ageMs < thresholdMs) {
      return;
    }

    this.alerts.alertWithCooldown(
      "no-events",
      thresholdMs,
      "warn",
      "No monitor events detected",
      `No bill-like network or DOM events have been detected for ${this.config.noEventAlertMinutes} minutes.`
    );
  }
}
