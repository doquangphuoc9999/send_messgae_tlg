import { Logger } from "pino";
import { Page, Response } from "playwright";
import { AppConfig } from "../config";
import { maybeContainsBillData } from "../parsers/billParser";
import { RawBillEventInput } from "../parsers/types";

export type RawEventHandler = (input: RawBillEventInput) => Promise<void>;

export function attachNetworkMonitor(config: AppConfig, logger: Logger, page: Page, onRawEvent: RawEventHandler): void {
  page.on("response", (response) => {
    handleResponse(config, logger, response, onRawEvent).catch((error) => {
      logger.debug({ error, url: response.url() }, "Network response monitor skipped response");
    });
  });

  page.on("websocket", (socket) => {
    logger.debug({ url: socket.url() }, "WebSocket attached");
    socket.on("framereceived", (frame) => {
      handleWebSocketFrame(config, logger, socket.url(), frame.payload, onRawEvent).catch((error) => {
        logger.debug({ error, url: socket.url() }, "WebSocket frame monitor skipped frame");
      });
    });
  });
}

async function handleResponse(
  config: AppConfig,
  logger: Logger,
  response: Response,
  onRawEvent: RawEventHandler
): Promise<void> {
  const request = response.request();
  const resourceType = request.resourceType();
  const url = response.url();
  if (isIgnoredNetworkUrl(url)) {
    return;
  }

  if (!["xhr", "fetch", "document"].includes(resourceType)) {
    return;
  }

  const contentType = response.headers()["content-type"] ?? "";
  if (!/json|text|html|javascript|event-stream/i.test(contentType)) {
    return;
  }

  const rawText = await response.text();
  if (!rawText || rawText.length > config.rawEventMaxBytes || isIgnoredResponseBody(rawText) || !maybeContainsBillData(rawText)) {
    return;
  }

  const rawPayload = tryParseJson(rawText);
  logger.debug({ url, resourceType, status: response.status() }, "Bill-like network response detected");

  await onRawEvent({
    source: "network",
    rawPayload,
    rawText,
    url,
    eventType: `response:${resourceType}`
  });
}

async function handleWebSocketFrame(
  config: AppConfig,
  logger: Logger,
  url: string,
  payload: string | Buffer,
  onRawEvent: RawEventHandler
): Promise<void> {
  const rawText = Buffer.isBuffer(payload) ? payload.toString("utf8") : payload;
  if (!rawText || rawText.length > config.rawEventMaxBytes || !maybeContainsBillData(rawText)) {
    return;
  }

  logger.debug({ url }, "Bill-like WebSocket frame detected");
  await onRawEvent({
    source: "websocket",
    rawPayload: tryParseJson(rawText),
    rawText,
    url,
    eventType: "websocket:frame-received"
  });
}

function tryParseJson(text: string): unknown | undefined {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isIgnoredNetworkUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return (
      url.hostname === "challenges.cloudflare.com" ||
      url.hostname.endsWith(".cloudflare.com") ||
      url.pathname.includes("/cdn-cgi/challenge-platform/")
    );
  } catch {
    return false;
  }
}

function isIgnoredResponseBody(rawText: string): boolean {
  const lowerText = rawText.toLowerCase().slice(0, 20_000);
  return (
    lowerText.includes("checking your browser") ||
    lowerText.includes("/cdn-cgi/challenge-platform/") ||
    lowerText.includes("cf-turnstile") ||
    lowerText.includes("window._env_={") ||
    lowerText.includes("window.__specenvp")
  );
}
