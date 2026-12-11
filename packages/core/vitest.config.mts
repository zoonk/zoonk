import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { configDefaults, defineConfig } from "vitest/config";
import {
  DATABASE_TEST_TIMEOUT_MS,
  DATABASE_TEST_WORKERS,
  getTestRunEnvironment,
} from "../db/src/test-environment.ts";

/** Match the apps' raw-loader so prompt versions agree with production. */
const markdownAsText = {
  enforce: "pre" as const,
  name: "markdown-as-text",
  transform(code: string, id: string) {
    return id.endsWith(".md") ? `export default ${JSON.stringify(code)};` : null;
  },
};

/** Tests of code that never reaches the database run without one, so they start in a second. */
const UNIT_TESTS = "src/**/*.unit.test.ts";

/** File-local module mocks persist in shared workers, so those files require isolation. */
const OWN_MOCKS = globSync("src/**/*.test.ts", {
  cwd: import.meta.dirname,
  exclude: [UNIT_TESTS],
}).filter((file) =>
  /\bvi\.(?:mock|doMock|unmock)\(/u.test(readFileSync(resolve(import.meta.dirname, file), "utf8")),
);

/** These files change live-call admission and the shared free day, which every learner's call reads. */
const LIVE_CALL_POLICY_TEST = "src/language/conversations/live-calls.test.ts";
const MISSION_COMPLETION_TEST = "src/mistakes/mission-completion-paths.test.ts";
/** The clip audit scans the whole Library and must run before other files add audio fixtures. */
const CLIP_AUDIT_TEST = "src/staff/audit-clips.test.ts";
/**
 * Table-wide locks and triggers on shared tables must run after parallel files and apart from one
 * another: they block or change every other file's writes to that table.
 */
const TABLE_LOCK_TESTS = globSync("src/**/*.test.ts", {
  cwd: import.meta.dirname,
  exclude: [UNIT_TESTS, MISSION_COMPLETION_TEST],
}).filter((file) =>
  /\b(?:LOCK TABLE|(?:CREATE|DROP) TRIGGER)\b/u.test(
    readFileSync(resolve(import.meta.dirname, file), "utf8"),
  ),
);

// The plan writer tests measure one source-version mark while sweeping all retired steps.
const SERIAL_DATABASE_TESTS = [
  CLIP_AUDIT_TEST,
  MISSION_COMPLETION_TEST,
  "src/library/plan-source-writers.test.ts",
  ...TABLE_LOCK_TESTS,
];

const ORDERED_TESTS = [LIVE_CALL_POLICY_TEST, ...SERIAL_DATABASE_TESTS];

const ISOLATED_MOCK_TESTS = OWN_MOCKS.filter((file) => !ORDERED_TESTS.includes(file));
const PARALLEL_TEST_GROUP = 1;
const MISSION_TEST_GROUP = 2;

/** Vitest runs a project's global setup only when the run selects one of its files. */
const AI_PROVIDER = "../ai/setup-test-provider.ts";

/**
 * `attachDatabasePool` copies the pool's `connect` when `@zoonk/db` loads, so the counter must patch
 * pg before then, or queries waiting for a connection count toward whoever released it.
 */
const STATEMENT_COUNTER = "@zoonk/testing/statement-counter";

const DATABASE = {
  globalSetup: ["./global-setup.mts"],
  setupFiles: [STATEMENT_COUNTER, AI_PROVIDER, "./setup-tests.ts"],
};

const UNIT_SETUP = [AI_PROVIDER, "./setup-unit-tests.ts"];
const LIVE_CALL_POLICY_TEST_GROUP = 3;

export default defineConfig({
  plugins: [markdownAsText],
  resolve: {
    alias: { "server-only": resolve(import.meta.dirname, "__mocks__/server-only.ts") },
    tsconfigPaths: true,
  },
  test: {
    env: { ...getTestRunEnvironment(), NEXT_PUBLIC_APP_DOMAIN: "localhost:9000" },
    environment: "node",
    maxWorkers: DATABASE_TEST_WORKERS,
    projects: [
      {
        extends: true,
        test: {
          ...DATABASE,
          include: [CLIP_AUDIT_TEST],
          name: "clip-audit",
          sequence: { groupOrder: 0 },
        },
      },
      { extends: true, test: { include: [UNIT_TESTS], name: "unit", setupFiles: UNIT_SETUP } },
      {
        extends: true,
        test: {
          ...DATABASE,
          exclude: [...configDefaults.exclude, UNIT_TESTS, ...OWN_MOCKS, ...ORDERED_TESTS],
          isolate: false,
          name: "shared",
        },
      },
      { extends: true, test: { ...DATABASE, include: ISOLATED_MOCK_TESTS, name: "own-mocks" } },
      {
        extends: true,
        test: {
          ...DATABASE,
          fileParallelism: false,
          include: SERIAL_DATABASE_TESTS,
          name: "mission-completion",
          sequence: { groupOrder: MISSION_TEST_GROUP },
        },
      },
      {
        extends: true,
        test: {
          ...DATABASE,
          include: [LIVE_CALL_POLICY_TEST],
          name: "live-call-policy",
          sequence: { groupOrder: LIVE_CALL_POLICY_TEST_GROUP },
        },
      },
    ],
    sequence: { groupOrder: PARALLEL_TEST_GROUP },
    testTimeout: DATABASE_TEST_TIMEOUT_MS,
  },
});
