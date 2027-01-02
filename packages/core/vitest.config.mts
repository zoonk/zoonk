import "../testing/src/refuse-live-zoonk.mjs";
import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { configDefaults, defineConfig } from "vitest/config";
import {
  DATABASE_TEST_POLL,
  DATABASE_TEST_TIMEOUT_MS,
  DATABASE_TEST_WORKERS,
  getAppRunEnvironment,
} from "../db/src/test-environment.ts";
import { balancedSequencer } from "../testing/src/balanced-sequencer.ts";
import { longFileReporter } from "../testing/src/long-file-reporter.ts";
import seconds from "./test-seconds.json" with { type: "json" };

/** The apps import Markdown as its text too, so prompt versions agree with production. */
const markdownAsText = {
  enforce: "pre" as const,
  name: "markdown-as-text",
  transform(code: string, id: string) {
    return id.endsWith(".md") ? `export default ${JSON.stringify(code)};` : null;
  },
};

/** Tests of code that never reaches the database run without one, so they start in a second. */
const UNIT_TESTS = "src/**/*.unit.test.ts";

function listDatabaseTests(pattern: RegExp): string[] {
  return globSync("src/**/*.test.ts", { cwd: import.meta.dirname, exclude: [UNIT_TESTS] }).filter(
    (file) => pattern.test(readFileSync(resolve(import.meta.dirname, file), "utf8")),
  );
}

/** File-local module mocks persist in shared workers, so those files require isolation. */
const OWN_MOCKS = listDatabaseTests(/\bvi\.(?:mock|doMock|unmock)\(/u);

/** These files change live-call admission and the shared free day, which every learner's call reads. */
const LIVE_CALL_POLICY_TEST = "src/language/conversations/live-calls.test.ts";
const MISSION_COMPLETION_TEST = "src/mistakes/mission-completion-paths.test.ts";
/**
 * Table-wide locks and triggers on shared tables must run after parallel files and apart from one
 * another: they block or change every other file's writes to that table.
 */
const TABLE_LOCK_TESTS = listDatabaseTests(/\b(?:LOCK TABLE|(?:CREATE|DROP) TRIGGER)\b/u).filter(
  (file) => file !== MISSION_COMPLETION_TEST,
);

/**
 * Every law's course is Zoonk's own, and settling one settles them all by the clock of whoever asks. A file whose
 * clock is days away would end what these are still writing, and these write what other files expect unwritten.
 */
const LAW_WRITING_TESTS = listDatabaseTests(/_test-utils\/law-jobs"/u);

/** These hold a lock other files take too, and count who waits for it. */
const SHARED_LOCK_TESTS = [
  "src/brands/pages/change-address.test.ts",
  "src/library/exams/find-exam.test.ts",
];

/** It takes a currency's rate away, which the bills of every company in it read. */
const MISSING_RATE_TEST = "src/teams/money/first-exchange-rate.test.ts";

const SERIAL_DATABASE_TESTS = [
  MISSING_RATE_TEST,
  MISSION_COMPLETION_TEST,
  // Every trial has its content from one pot, which its test empties.
  "src/schools/content/content-limits.test.ts",
  // Only a few things are written at once, whoever asks, so these first end what other files left being written.
  "src/schools/content/language-work.test.ts",
  "src/schools/library/ask-questions.test.ts",
  // On a later day, every lesson's replaced screens are deleted, those another file's learner still plays too.
  "src/schools/work/given-lesson.test.ts",
  "src/teams/lessons/four-runs.test.ts",
  // The sweep lists a few of every brand that owes work, so its test first settles all of them.
  ...TABLE_LOCK_TESTS,
  ...SHARED_LOCK_TESTS,
  ...LAW_WRITING_TESTS,
];

/** Reads the Library as the seed wrote it, before other files' courses and goals join its shelves. */
const SEED_READ_TEST = "src/catalog/seeded-sample-lessons.test.ts";

const ORDERED_TESTS = [SEED_READ_TEST, LIVE_CALL_POLICY_TEST, ...SERIAL_DATABASE_TESTS];

/** One file that takes many times as long as any other, so it runs in parts side by side. */
const LIVES_TEST = "src/teams/money/a-company-at-random.test.ts";
const MOST_LIFE_PARTS = 15;

/** A run of a few lives has a part for each, and one of the lives it names has one for all. */
const LIFE_PARTS = process.env.LIFE_SEEDS
  ? 1
  : Math.min(MOST_LIFE_PARTS, Number(process.env.LIVES ?? MOST_LIFE_PARTS));

const ISOLATED_MOCK_TESTS = OWN_MOCKS.filter(
  (file) => file !== LIVES_TEST && !ORDERED_TESTS.includes(file),
);

const SEED_READ_TEST_GROUP = 0;
const PARALLEL_TEST_GROUP = 1;
const MISSION_TEST_GROUP = 2;

/** Vitest runs a project's global setup only when the run selects one of its files. */
const AI_PROVIDER = "../ai/setup-test-provider.ts";

const ENVIRONMENT = { ...getAppRunEnvironment(), NEXT_PUBLIC_APP_DOMAIN: "localhost:9000" };

const DATABASE = {
  globalSetup: ["./global-setup.mts"],
  setupFiles: [AI_PROVIDER, "./setup-tests.ts"],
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
    env: ENVIRONMENT,
    environment: "node",
    expect: { poll: DATABASE_TEST_POLL },
    // A hook writes a test's rows, so it takes as long as one.
    hookTimeout: DATABASE_TEST_TIMEOUT_MS,
    maxWorkers: DATABASE_TEST_WORKERS,
    projects: [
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
      ...Array.from({ length: LIFE_PARTS }, (_, index) => ({
        extends: true as const,
        test: {
          ...DATABASE,
          env: { ...ENVIRONMENT, LIFE_PART: `${index + 1}/${LIFE_PARTS}` },
          include: [LIVES_TEST],
          name: `lives-${index + 1}`,
        },
      })),
      {
        extends: true,
        test: {
          ...DATABASE,
          include: [SEED_READ_TEST],
          name: "seed-read",
          sequence: { groupOrder: SEED_READ_TEST_GROUP },
        },
      },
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
    reporters: [...configDefaults.reporters, longFileReporter()],
    sequence: { groupOrder: PARALLEL_TEST_GROUP, sequencer: balancedSequencer(seconds) },
    testTimeout: DATABASE_TEST_TIMEOUT_MS,
  },
});
