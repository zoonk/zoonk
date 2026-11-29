import { globSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { configDefaults, defineConfig } from "vitest/config";
import { getTestRunEnvironment } from "../db/src/test-environment.ts";

/** Match the apps' raw-loader so prompt versions agree with production. */
const markdownAsText = {
  enforce: "pre" as const,
  name: "markdown-as-text",
  transform(code: string, id: string) {
    return id.endsWith(".md") ? `export default ${JSON.stringify(code)};` : null;
  },
};

/** Each node-postgres worker pool may open 10 connections; one worker per core exceeds PostgreSQL's default 100. */
const MAX_DATABASE_WORKERS = 6;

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
/** Table-wide locks must run after parallel files and apart from one another. */
const REQUEST_INSTANT_TEST = "src/learner/facts/request-instant.test.ts";
const MIND_MAP_CLAIM_RACE_TEST = "src/mind-maps/mind-map-claim-race.test.ts";

const TABLE_LOCK_TESTS = [REQUEST_INSTANT_TEST, MIND_MAP_CLAIM_RACE_TEST];

const ORDERED_CALL_TESTS = [LIVE_CALL_POLICY_TEST, MISSION_COMPLETION_TEST];
const ORDERED_TESTS = [...ORDERED_CALL_TESTS, ...TABLE_LOCK_TESTS];

const ISOLATED_MOCK_TESTS = OWN_MOCKS.filter((file) => !ORDERED_TESTS.includes(file));
const MISSION_TEST_GROUP = 1;

/** Vitest runs a project's global setup only when the run selects one of its files. */
const DATABASE = { globalSetup: ["./global-setup.mts"], setupFiles: ["./setup-tests.ts"] };
const UNIT_SETUP = "./setup-unit-tests.ts";
const LIVE_CALL_POLICY_TEST_GROUP = 2;

export default defineConfig({
  plugins: [markdownAsText],
  resolve: {
    alias: { "server-only": resolve(import.meta.dirname, "__mocks__/server-only.ts") },
    tsconfigPaths: true,
  },
  test: {
    env: { ...getTestRunEnvironment(), NEXT_PUBLIC_APP_DOMAIN: "localhost:9000" },
    environment: "node",
    maxWorkers: Math.min(MAX_DATABASE_WORKERS, availableParallelism()),
    projects: [
      { extends: true, test: { include: [UNIT_TESTS], name: "unit", setupFiles: [UNIT_SETUP] } },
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
          include: [MISSION_COMPLETION_TEST, ...TABLE_LOCK_TESTS],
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
    testTimeout: 15_000,
  },
});
