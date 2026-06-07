export function nowIso(): string {
  return new Date().toISOString();
}

export function minutesToMs(minutes: number): number {
  return minutes * 60 * 1000;
}

export function secondsToMs(seconds: number): number {
  return seconds * 1000;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
