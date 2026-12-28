import { resolve } from "node:path";
import { defineConfig } from "vitest/config";
import { DATABASE_TEST_TIMEOUT_MS } from "./packages/db/src/test-environment.ts";
import { refuseLiveZoonk } from "./packages/testing/src/live-zoonk.ts";

export default defineConfig({
  assetsInclude: ["**/*.md"],
  resolve: {
    alias: {
      "server-only": resolve(import.meta.dirname, "packages/core/__mocks__/server-only.ts"),
    },
    tsconfigPaths: true,
  },
  test: {
    env: refuseLiveZoonk(),
    environment: "node",
    globalSetup: ["./scripts/test-temp-folder.mts"],
    hookTimeout: DATABASE_TEST_TIMEOUT_MS,
    include: [
      "apps/apple/scripts/*.test.mts",
      "scripts/agents/*.test.mts",
      "scripts/check/*.test.mts",
      "scripts/deploy/*.test.mts",
      "scripts/dev/*.test.mts",
      "scripts/e2e/*.test.mts",
      "scripts/perf/*.test.mts",
      "scripts/*.test.mts",
      "scripts/pr/*.test.mts",
      "scripts/theme/*.test.mts",
      "scripts/verify/*.test.mts",
      "scripts/worktree/*.test.mts",
    ],
    testTimeout: DATABASE_TEST_TIMEOUT_MS,
  },
});
