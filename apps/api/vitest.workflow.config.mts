import "../../packages/testing/src/refuse-live-zoonk.mjs";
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
    // On CI's 4-core runners, 4 files at once take a fifth less time than 3, and 5 no less than 4.
    // More starved steps past their inline lease on slower ones, so they ran twice and tests failed.
    maxWorkers: 4,
    server: { deps: { inline: [/@workflow\/vitest/u] } },
    setupFiles: ["../../packages/ai/setup-test-provider.ts", "./setup-workflow-tests.ts"],
    silent: "passed-only",
    // The Workflow runtime waits at least 1 s before each step retry, so a step that uses all 3 of
    // its retries holds its test for 3 s. A file's first run also loads the workflow bundle, which
    // with 4 files at once on CI took a first test up to 18 s.
    testTimeout: 30_000,
  },
});
