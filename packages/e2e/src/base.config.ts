import { cpus } from "node:os";
import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { asAppRole } from "@zoonk/db/app-role";
import { assertBrowserLaunchAllowed } from "@zoonk/testing/browser-preflight";
import { REFUSE_LIVE_ZOONK_ARG } from "@zoonk/testing/live-zoonk";
import { getLocalServerEnvironment } from "../../../scripts/dev/process.mts";
import { DATABASE_TEST_WORKERS, getTestEnvironment } from "../../db/src/test-environment";

const CHROMIUM_PROJECT = {
  name: "chromium",
  use: { ...devices["Desktop Chrome"], launchOptions: { args: [REFUSE_LIVE_ZOONK_ARG] } },
};

/** Fails a hung CI run with Playwright's summary before its E2E job's 15-minute limit kills it with none. */
const CI_GLOBAL_TIMEOUT_MS = 420_000;

const LOCAL_WORKERS = Math.min(DATABASE_TEST_WORKERS, Math.max(1, Math.floor(cpus().length / 2)));

export function createBaseConfig(options: {
  globalSetup?: string;
  testDir: string;
  webServerEnv?: Record<string, string>;
  webServerPort?: number;
}) {
  assertBrowserLaunchAllowed();

  const environment = getTestEnvironment("e2e");

  const app = {
    DATABASE_URL: asAppRole(environment.DATABASE_URL),
    DATABASE_URL_UNPOOLED: asAppRole(environment.DATABASE_URL_UNPOOLED),
  };
  // Playwright loads the config again in each worker.
  Object.assign(process.env, app, {
    TEST_OWNER_DATABASE_URL:
      process.env.TEST_OWNER_DATABASE_URL ?? environment.DATABASE_URL_UNPOOLED,
  });

  return defineConfig({
    captureGitInfo: { commit: false, diff: false },
    forbidOnly: Boolean(process.env.CI),
    fullyParallel: true,
    globalSetup: [
      resolve(import.meta.dirname, "give-database.ts"),
      ...(options.globalSetup ? [options.globalSetup] : []),
    ],
    globalTimeout: process.env.CI ? CI_GLOBAL_TIMEOUT_MS : 0,
    projects: [CHROMIUM_PROJECT],
    reporter: [
      ...(process.env.CI ? [["github"] as const] : []),
      ["list"],
      [resolve(import.meta.dirname, "failed-requests.ts")],
    ],
    retries: process.env.CI ? 2 : 0,
    retryStrategy: process.env.CI ? "isolated" : "immediate",
    testDir: options.testDir,
    use: {
      screenshot: process.env.CI ? "off" : "only-on-failure",
      // Learners in tests live in UTC, the zone their goals and fixtures date days in, so the
      // learner's day never differs from the UTC day late at night on a machine in another zone.
      timezoneId: "UTC",
      trace: process.env.CI ? "off" : "on-first-retry",
      video: process.env.CI ? "off" : "retain-on-failure",
    },
    webServer: {
      command: `pnpm start:app -p ${options.webServerPort ?? 0}`,
      env: {
        ...environment,
        ...app,
        ...getLocalServerEnvironment({ environment: process.env, launcherPids: [process.pid] }),
        STRIPE_SECRET_KEY: "sk_test_fake",
        TEST_OWNER_DATABASE_URL: "",
        ...options.webServerEnv,
      },
      // Let pnpm forward shutdown to the server in its separate process group.
      gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
      timeout: 120_000,
      wait: { stdout: /-\s+Local:\s+(?<E2E_BASE_URL>http:\/\/localhost:(?<E2E_PORT>\d+))/u },
    },
    workers: process.env.CI ? undefined : LOCAL_WORKERS,
  });
}
