import "../../packages/testing/src/refuse-live-zoonk.mjs";
import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { configDefaults, defineConfig } from "vitest/config";
import {
  DATABASE_TEST_POLL,
  DATABASE_TEST_TIMEOUT_MS,
  DATABASE_TEST_WORKERS,
  getAppRunEnvironment,
} from "../../packages/db/src/test-environment.ts";
import { balancedSequencer } from "../../packages/testing/src/balanced-sequencer.ts";
import { longFileReporter } from "../../packages/testing/src/long-file-reporter.ts";
import seconds from "./test-seconds.json" with { type: "json" };

/** Tests of code that never reaches the database run without one, so they start in a second. */
const UNIT_TESTS = [
  "contract/**/*.unit.test.ts",
  "src/**/*.unit.test.ts",
  "scripts/**/*.unit.test.ts",
];

/** Vitest runs a project's global setup only when the run selects one of its files. */
const AI_PROVIDER = "../../packages/ai/setup-test-provider.ts";

const DATABASE = {
  globalSetup: ["./global-setup.mts"],
  setupFiles: [AI_PROVIDER, "./setup-tests.ts"],
};

/**
 * A mocked module stays mocked in its worker, so files that mock their own run in a fresh worker
 * each; every other file shares workers and loads the app once per worker.
 */
const OWN_MOCKS = globSync(["src/**/*.test.ts", "scripts/**/*.test.ts"], {
  cwd: import.meta.dirname,
  exclude: UNIT_TESTS,
}).filter((file) =>
  /\bvi\.(?:mock|doMock|unmock)\(/u.test(readFileSync(resolve(import.meta.dirname, file), "utf8")),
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
      // Every deployment has one, and a test that runs as one would miss it.
      BETTER_AUTH_SECRET: "a-login-secret-only-tests-have",
      ...getAppRunEnvironment(),
      NEXT_PUBLIC_APP_DOMAIN: "localhost:9002",
    },
    environment: "node",
    // Real Workflow execution runs in its own config (`vitest.workflow.config.mts`).
    exclude: ["**/node_modules/**", "**/e2e/**", "**/*.integration.test.ts"],
    expect: { poll: DATABASE_TEST_POLL },
    // A hook writes a test's rows, so it takes as long as one.
    hookTimeout: DATABASE_TEST_TIMEOUT_MS,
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
          exclude: [...UNIT_TESTS, ...OWN_MOCKS],
          isolate: false,
          name: "shared",
        },
      },
      { extends: true, test: { ...DATABASE, include: OWN_MOCKS, name: "own-mocks" } },
    ],
    reporters: [...configDefaults.reporters, longFileReporter()],
    sequence: { sequencer: balancedSequencer(seconds) },
    // Tests read and write the real database; on CI two suites share a runner, where a test takes
    // several times as long as it does locally. A test that hangs still fails.
    testTimeout: DATABASE_TEST_TIMEOUT_MS,
  },
});
