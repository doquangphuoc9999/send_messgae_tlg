import fs from "node:fs";
import path from "node:path";
import pino, { Logger } from "pino";
import { AppConfig } from "../config";

export function createLogger(config: AppConfig): Logger {
  const streams: pino.StreamEntry[] = [
    {
      stream: process.stdout
    }
  ];

  if (config.logFilePath) {
    fs.mkdirSync(path.dirname(config.logFilePath), { recursive: true });
    streams.push({
      stream: pino.destination({ dest: config.logFilePath, mkdir: true, sync: false })
    });
  }

  return pino(
    {
      level: config.logLevel,
      base: {
        service: "betting-bill-monitor"
      }
    },
    pino.multistream(streams)
  );
}
