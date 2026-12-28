import { defineConfig, devices } from "@playwright/test";
import { assertBrowserLaunchAllowed } from "@zoonk/testing/browser-preflight";

assertBrowserLaunchAllowed();

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], locale: "en-US" } }],
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  testDir: "./e2e",
  webServer: {
    command: "pnpm start:app -p 0",
    env: { E2E_TESTING: "true" },
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    wait: { stdout: /-\s+Local:\s+http:\/\/localhost:(?<E2E_PEOPLE_PORT>\d+)/u },
  },
});
