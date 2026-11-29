import { isBlockedTestCall } from "./blocked-test-call";

function isTestEnvironment(): boolean {
  return process.env.NODE_ENV === "test";
}

/**
 * Skips Vitest, whose tests assert what failed, and model calls the test kill switch stopped, which
 * fail by design in E2E.
 */
export function logError(...args: unknown[]): void {
  if (!isTestEnvironment() && !args.some((arg) => isBlockedTestCall(arg))) {
    // oxlint-disable-next-line no-console -- The shared logger: the one place app code writes to the console.
    console.error(...args);
  }
}

export function logInfo(...args: unknown[]): void {
  if (!isTestEnvironment()) {
    // oxlint-disable-next-line no-console -- The shared logger: the one place app code writes to the console.
    console.info(...args);
  }
}
