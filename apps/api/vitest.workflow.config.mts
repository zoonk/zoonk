import "../../packages/testing/src/refuse-live-zoonk.mjs";
import { resolve } from "node:path";
import { workflowTransformPlugin } from "@workflow/rollup";
import { defineConfig } from "vitest/config";
import {
  DATABASE_TEST_POLL,
  DATABASE_TEST_TIMEOUT_MS,
  getTestRunEnvironment,
} from "../../packages/db/src/test-environment.ts";

/**
 * The Workflow runtime waits at least 1 s before each step retry, so a step that uses all 3 of its
 * retries holds its test for 3 s, and CI's limit for other database tests is too short here.
 */
const RETRIES_TIMEOUT_MS = 30_000;

export default defineConfig({
  assetsInclude: ["**/*.md"],
  plugins: [workflowTransformPlugin({ exclude: [".workflow-vitest/"] })],
  resolve: {
    alias: [
      {
        find: /^server-only$/u,
        replacement: resolve(import.meta.dirname, "./mocks/server-only.ts"),
      },
    ],
    dedupe: ["next"],
    tsconfigPaths: true,
  },
  test: {
    env: {
      ...getTestRunEnvironment(),
      AI_GATEWAY_API_KEY: "",
      GOOGLE_GENERATIVE_AI_API_KEY: "",
      NEXT_PUBLIC_APP_DOMAIN: "localhost:9002",
    },
    environment: "node",
    expect: { poll: DATABASE_TEST_POLL },
    globalSetup: ["../../packages/db/src/test-database.ts", "./workflow-test-bundle.ts"],
    include: ["src/**/*.integration.test.ts"],
    // On CI's 4-core runners, more files at once are no faster and starve steps past their inline
    // lease, so they run twice and tests fail.
    maxWorkers: 4,
    server: { deps: { inline: [/@workflow\/vitest/u] } },
    setupFiles: ["../../packages/ai/setup-test-provider.ts", "./setup-workflow-tests.ts"],
    silent: "passed-only",
    testTimeout: Math.max(DATABASE_TEST_TIMEOUT_MS, RETRIES_TIMEOUT_MS),
  },
});
