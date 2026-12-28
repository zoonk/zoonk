import { createBaseConfig } from "@zoonk/e2e/base.config";
import { CACHE_SECRET } from "./e2e/cache-secret";

export default createBaseConfig({
  globalSetup: "./e2e/global-setup.ts",
  testDir: "./e2e",
  webServerEnv: { APP_CACHE_SECRET: CACHE_SECRET },
});
