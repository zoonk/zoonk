import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { configDefaults, defineConfig } from "vitest/config";
import {
  DATABASE_TEST_TIMEOUT_MS,
  DATABASE_TEST_WORKERS,
  getTestRunEnvironment,
} from "../../packages/db/src/test-environment.ts";

/** Tests of code that never reaches the database run without one, so they start in a second. */
const UNIT_TESTS = ["src/**/*.unit.test.ts", "scripts/**/*.unit.test.ts"];

/** Vitest runs a project's global setup only when the run selects one of its files. */
const AI_PROVIDER = "../../packages/ai/setup-test-provider.ts";

/**
 * `attachDatabasePool` copies the pool's `connect` when `@zoonk/db` loads, so the counter must patch
 * pg before then, or queries waiting for a connection count toward whoever released it.
 */
const STATEMENT_COUNTER = "@zoonk/testing/statement-counter";

const DATABASE = {
  globalSetup: ["./global-setup.mts"],
  setupFiles: [STATEMENT_COUNTER, AI_PROVIDER, "./setup-tests.ts"],
};

/**
 * A mocked module stays mocked in its worker, so files that mock their own run in a fresh worker
 * each; every other file shares workers and loads the app once per worker.
 */
const OWN_MOCKS = globSync(["src/**/*.test.ts", "scripts/**/*.test.ts"], {
  cwd: import.meta.dirname,
  exclude: UNIT_TESTS,
}).filter(
  (file) =>
    !file.endsWith(".integration.test.ts") &&
    /\bvi\.(?:mock|doMock|unmock)\(/u.test(
      readFileSync(resolve(import.meta.dirname, file), "utf8"),
    ),
);

export default defineConfig({
  assetsInclude: ["**/*.md"],
  resolve: {
    alias: [
      {
        // Use auth's testing config in tests to avoid nextCookies() which requires Next.js context
        find: /^@zoonk\/auth$/u,
        replacement: resolve(import.meta.dirname, "../../packages/auth/src/testing.ts"),
      },
      { find: /^workflow$/u, replacement: resolve(import.meta.dirname, "./mocks/workflow.ts") },
      {
        find: /^workflow\/api$/u,
        replacement: resolve(import.meta.dirname, "./mocks/workflow-api.ts"),
      },
      {
        find: /^workflow\/runtime$/u,
        replacement: resolve(import.meta.dirname, "./mocks/workflow-runtime.ts"),
      },
      {
        find: /^server-only$/u,
        replacement: resolve(import.meta.dirname, "./mocks/server-only.ts"),
      },
    ],
    // Core resolves its own copy of Next (other peers), so without this its `next/cache` escapes the setup mock.
    dedupe: ["next"],
    tsconfigPaths: true,
  },
  test: {
    env: {
      AI_GATEWAY_API_KEY: "",
      ...getTestRunEnvironment(),
      NEXT_PUBLIC_APP_DOMAIN: "localhost:9002",
    },
    environment: "node",
    // Real Workflow execution runs in its own config (`vitest.workflow.config.mts`).
    exclude: ["**/node_modules/**", "**/e2e/**", "**/*.integration.test.ts"],
    maxWorkers: DATABASE_TEST_WORKERS,
    projects: [
      {
        extends: true,
        test: {
          include: UNIT_TESTS,
          name: "unit",
          setupFiles: [AI_PROVIDER, "./setup-unit-tests.ts"],
        },
      },
      {
        extends: true,
        test: {
          ...DATABASE,
          exclude: [
            ...configDefaults.exclude,
            "**/e2e/**",
            "**/*.integration.test.ts",
            ...UNIT_TESTS,
            ...OWN_MOCKS,
          ],
          isolate: false,
          name: "shared",
        },
      },
      { extends: true, test: { ...DATABASE, include: OWN_MOCKS, name: "own-mocks" } },
    ],
    // Tests read and write the real database; on CI two suites share a 4-vCPU runner, where a test
    // that takes a second locally takes four or five. A test that hangs still fails.
    testTimeout: DATABASE_TEST_TIMEOUT_MS,
  },
});
