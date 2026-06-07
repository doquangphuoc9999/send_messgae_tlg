import { Logger } from "pino";
import { Page } from "playwright";
import { maybeContainsBillData } from "../parsers/billParser";
import { RawEventHandler } from "./networkMonitor";

const EXPOSED_FUNCTION = "__bettingBillMonitorDomEvent";

export async function attachDomMonitor(logger: Logger, page: Page, onRawEvent: RawEventHandler): Promise<void> {
  await page.exposeFunction(EXPOSED_FUNCTION, async (rawText: string) => {
    if (!rawText || !maybeContainsBillData(rawText)) {
      return;
    }

    logger.debug({ url: page.url() }, "Bill-like DOM mutation detected");
    await onRawEvent({
      source: "dom",
      rawText,
      url: page.url(),
      eventType: "dom:mutation"
    });
  });

  await page.addInitScript((functionName) => {
    const install = () => {
      const target = document.body;
      if (!target || Reflect.get(window, "__bettingBillMonitorInstalled")) {
        return;
      }
      Reflect.set(window, "__bettingBillMonitorInstalled", true);
      let lastSent = "";
      let timer: number | undefined;

      const emit = (text: string) => {
        const normalized = text.trim().slice(0, 8000);
        if (!normalized || normalized === lastSent) {
          return;
        }
        lastSent = normalized;
        const exposed = Reflect.get(window, functionName);
        if (typeof exposed === "function") {
          void exposed(normalized);
        }
      };

      const observer = new MutationObserver((mutations) => {
        const chunks: string[] = [];
        for (const mutation of mutations) {
          for (const node of Array.from(mutation.addedNodes)) {
            const text = node.textContent?.trim();
            if (text) {
              chunks.push(text);
            }
          }
        }

        if (chunks.length === 0) {
          return;
        }

        window.clearTimeout(timer);
        timer = window.setTimeout(() => emit(chunks.join("\n")), 500);
      });

      observer.observe(target, {
        childList: true,
        subtree: true,
        characterData: true
      });
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", install, { once: true });
    } else {
      install();
    }
  }, EXPOSED_FUNCTION);

  await page.evaluate(() => {
    window.dispatchEvent(new Event("codex-bill-monitor-ready"));
  });
}
