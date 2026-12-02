import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  assetsInclude: ["**/*.md"],
  resolve: {
    alias: {
      "server-only": resolve(import.meta.dirname, "packages/core/__mocks__/server-only.ts"),
    },
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    globalSetup: ["./scripts/test-temp-folder.mts"],
    include: [
      "apps/apple/scripts/*.test.mts",
      "apps/evals/src/**/*.test.ts",
      "scripts/agents/*.test.mts",
      "scripts/characters/*.test.mts",
      "scripts/deploy/*.test.mts",
      "scripts/dev/*.test.mts",
      "scripts/e2e/*.test.mts",
      "scripts/perf/*.test.mts",
      "scripts/*.test.mts",
      "scripts/pr/*.test.mts",
      "scripts/sounds/*.test.mts",
      "scripts/theme/*.test.mts",
      "scripts/verify/*.test.mts",
      "scripts/worktree/*.test.mts",
    ],
  },
});
