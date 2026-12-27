import { onTestFinished, vi } from "vitest";
import { type FailureReport, registerFailureReporter } from "../logger";

/**
 * @internal Shared by every workspace's tests.
 * Records what `reportFailure` sends to Sentry for the rest of the test, as it would in production,
 * where Vitest's own runs stay silent. The console lines it writes on the way are muted.
 */
export function recordFailureReports(): FailureReport[] {
  const sent: FailureReport[] = [];
  const consoleSpies = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")];

  consoleSpies.forEach((spy) => spy.mockImplementation(() => null));
  vi.stubEnv("NODE_ENV", "production");
  // What a test before this one sealed still opens.
  vi.stubEnv(
    "BETTER_AUTH_SECRET",
    process.env.BETTER_AUTH_SECRET ?? "a-login-secret-every-deployment-has",
  );

  registerFailureReporter((report) => sent.push(report));

  onTestFinished(() => {
    globalThis.zoonkFailureReporter = undefined;
    consoleSpies.forEach((spy) => spy.mockRestore());
    vi.unstubAllEnvs();
  });

  return sent;
}
