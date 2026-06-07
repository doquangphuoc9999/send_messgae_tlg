import { Logger } from "pino";
import { Page } from "playwright";
import { AppConfig } from "../config";
import { loginSignalKeywords } from "../parsers/rules";
import { sleep } from "../utils/time";

export interface SessionState {
  loginRequired: boolean;
  manualVerificationRequired: boolean;
  reason?: string;
}

export class SessionWatcher {
  constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger
  ) {}

  async waitForManualLogin(page: Page, signal: AbortSignal): Promise<boolean> {
    await this.gotoTarget(page);

    let stableLoggedInChecks = 0;
    while (!signal.aborted) {
      const state = await this.detectSessionState(page);
      if (!state.loginRequired && !state.manualVerificationRequired) {
        stableLoggedInChecks += 1;
        if (stableLoggedInChecks >= 2) {
          this.logger.info("Logged-in session detected");
          return true;
        }

        this.logger.info("Possible logged-in session detected, waiting for one more stable check");
        await sleep(3000);
        continue;
      }

      stableLoggedInChecks = 0;
      this.logger.info({ state }, "Waiting for manual login or verification");
      await sleep(5000);
    }

    return false;
  }

  async monitorSession(
    page: Page,
    signal: AbortSignal,
    handlers: {
      onLoginRequired: (state: SessionState) => Promise<void>;
      onSessionRestored: () => Promise<void>;
    }
  ): Promise<void> {
    let wasBlocked = false;

    while (!signal.aborted) {
      const state = await this.detectSessionState(page);
      const blocked = state.loginRequired || state.manualVerificationRequired;

      if (blocked && !wasBlocked) {
        wasBlocked = true;
        await handlers.onLoginRequired(state);
      }

      if (!blocked && wasBlocked) {
        wasBlocked = false;
        await handlers.onSessionRestored();
      }

      await sleep(10000);
    }
  }

  async gotoTarget(page: Page): Promise<void> {
    await page.goto(this.config.targetUrl, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => undefined);
    await sleep(2000);
  }

  async detectSessionState(page: Page): Promise<SessionState> {
    const url = page.url().toLowerCase();
    const urlLooksLikeLogin = /login|signin|auth|verify|captcha|otp/.test(url);
    const hasPasswordInput = await page.locator("input[type='password']").first().isVisible({ timeout: 1000 }).catch(() => false);
    const loggedOutActionVisible = await page
      .getByRole("button", { name: /^(login|log in|sign up)$/i })
      .first()
      .isVisible({ timeout: 1000 })
      .catch(() => false);
    const bodyText = await page
      .evaluate(() => document.body?.innerText?.slice(0, 5000) ?? "")
      .catch(() => "");
    const lowerText = bodyText.toLowerCase();
    const manualVerificationRequired = [
      "captcha",
      "otp",
      "one-time",
      "verification",
      "verify your",
      "security check",
      "checking your browser",
      "turnstile",
      "cloudflare"
    ].some((keyword) => lowerText.includes(keyword));
    const textLooksLikeLogin = loginSignalKeywords.some((keyword) => lowerText.includes(keyword)) && hasPasswordInput;

    if (manualVerificationRequired) {
      return {
        loginRequired: true,
        manualVerificationRequired: true,
        reason: "captcha/OTP/manual verification appears to be required"
      };
    }

    if (urlLooksLikeLogin || hasPasswordInput || loggedOutActionVisible || textLooksLikeLogin) {
      return {
        loginRequired: true,
        manualVerificationRequired: false,
        reason: loggedOutActionVisible ? "login/sign up button is visible" : "login page or password prompt detected"
      };
    }

    return {
      loginRequired: false,
      manualVerificationRequired: false
    };
  }
}
