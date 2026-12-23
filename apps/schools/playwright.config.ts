import { createBaseConfig } from "@zoonk/e2e/base.config";
import { asAppRole } from "../../packages/db/src/app-role";
import { getTestEnvironment } from "../../packages/db/src/test-environment";

const { DATABASE_URL, DATABASE_URL_UNPOOLED } = getTestEnvironment("e2e");

// The app and its tests connect as production does: a superuser would read a school from anywhere.
const asApp = {
  DATABASE_URL: asAppRole(DATABASE_URL),
  DATABASE_URL_UNPOOLED: asAppRole(DATABASE_URL_UNPOOLED),
};

Object.assign(process.env, asApp, {
  // Each worker loads this file again, with the address it replaced already gone.
  SUPERUSER_DATABASE_URL: process.env.SUPERUSER_DATABASE_URL ?? DATABASE_URL_UNPOOLED,
});

const config = createBaseConfig({
  globalSetup: "./e2e/give-database.ts",
  testDir: "./e2e",
  webServerEnv: asApp,
});

export default config;
