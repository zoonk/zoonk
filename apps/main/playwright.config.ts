import { createBaseConfig } from "@zoonk/e2e/base.config";

const config = createBaseConfig({
  globalSetup: "./e2e/global-setup.ts",
  testDir: "./e2e",
  webServerPort: process.env.MAIN_APP_URL ? Number(new URL(process.env.MAIN_APP_URL).port) : 0,
});

const playwrightConfig = {
  ...config,
  // Saves and page transitions can take longer than Playwright's default under CI load.
  expect: { timeout: 15_000 },
};

export default playwrightConfig;
