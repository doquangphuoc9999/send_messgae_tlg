import fs from "node:fs";
import { BrowserContext, Page, chromium } from "playwright";
import { AppConfig } from "../config";

export interface BrowserSession {
  context: BrowserContext;
  page: Page;
}

export async function launchBrowser(config: AppConfig): Promise<BrowserSession> {
  fs.mkdirSync(config.browserProfilePath, { recursive: true });

  const args = [];

  if (config.browserNoSandbox) {
    args.push("--disable-dev-shm-usage");
  }

  if (config.browserRemoteDebuggingPort) {
    args.push(`--remote-debugging-address=0.0.0.0`);
    args.push(`--remote-debugging-port=${config.browserRemoteDebuggingPort}`);
  }

  const context = await chromium.launchPersistentContext(config.browserProfilePath, {
    headless: config.browserHeadless,
    channel: config.browserChannel,
    chromiumSandbox: !config.browserNoSandbox,
    args,
    viewport: { width: 1366, height: 900 },
    ignoreHTTPSErrors: false,
    acceptDownloads: false
  });

  const page = context.pages()[0] ?? (await context.newPage());
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(30000);

  return { context, page };
}
