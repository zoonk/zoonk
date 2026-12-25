import { resolve } from "node:path";
import { workflowTransformPlugin } from "@workflow/rollup";
import { defineConfig } from "vitest/config";
import { getTestRunEnvironment } from "../../packages/db/src/test-environment.ts";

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
    globalSetup: ["../../packages/db/src/test-database.ts", "./workflow-test-bundle.ts"],
    include: ["src/**/*.integration.test.ts"],
    // These tests mostly wait on retries and sleeps: on CI's 4-core runners, 5 files at once take two
    // thirds of the time of 3. On 4 half-cores, 6 or more starved steps past their inline lease, so
    // they ran twice and tests failed.
    maxWorkers: 5,
    server: { deps: { inline: [/@workflow\/vitest/u] } },
    setupFiles: ["../../packages/ai/setup-test-provider.ts", "./setup-workflow-tests.ts"],
    silent: "passed-only",
    // The Workflow runtime waits at least 1 s before each step retry, so a step that uses all 3 of
    // its retries holds its test for 3 s. A file's first run also loads the workflow bundle, which
    // with 3 files at once on CI took a first test up to 15 s.
    testTimeout: 30_000,
  },
});
