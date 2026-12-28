import "../testing/src/refuse-live-zoonk.mjs";
import { defineConfig } from "vitest/config";
import {
  DATABASE_TEST_TIMEOUT_MS,
  DATABASE_TEST_WORKERS,
  getTestRunEnvironment,
} from "../db/src/test-environment.ts";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    env: { ...getTestRunEnvironment(), NEXT_PUBLIC_APP_DOMAIN: "localhost:3000" },
    environment: "node",
    globalSetup: ["../db/src/test-database.ts"],
    maxWorkers: DATABASE_TEST_WORKERS,
    setupFiles: ["./setup-tests.ts"],
    testTimeout: DATABASE_TEST_TIMEOUT_MS,
  },
});
