import { defineConfig, devices } from "@playwright/test";
import { assertBrowserLaunchAllowed } from "@zoonk/testing/browser-preflight";
import { REFUSE_LIVE_ZOONK_ARG } from "@zoonk/testing/live-zoonk";
import { FAKE_API_URL } from "./e2e/fake-api-url";

const BRAND_PAGES_SECRET = "e2e-secret";

assertBrowserLaunchAllowed();

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { args: [REFUSE_LIVE_ZOONK_ARG] },
        locale: "en-US",
      },
    },
  ],
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  testDir: "./e2e",
  webServer: [
    { command: "node e2e/fake-api.mts", env: { BRAND_PAGES_SECRET }, url: FAKE_API_URL },
    {
      command: "pnpm start:app -p 0",
      env: { BRAND_PAGES_SECRET, E2E_TESTING: "true" },
      gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
      wait: { stdout: /-\s+Local:\s+(?<E2E_BASE_URL>http:\/\/localhost:\d+)/u },
    },
  ],
});
