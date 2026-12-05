import { expect, test } from "vitest";
import { type PrFacts, prProgress } from "./status.mts";

function facts(overrides: Partial<PrFacts> = {}): PrFacts {
  return {
    checks: [
      { name: "code-quality", outcome: "passed", workflow: "Code Quality" },
      { name: "vitest", outcome: "passed", workflow: "Vitest" },
    ],
    conflicts: false,
    headSha: "abc",
    isDraft: false,
    number: 1,
    open: true,
    requiredChecks: ["code-quality", "vitest"],
    reviewersWorking: [],
    runningWorkflows: [],
    unresolvedThreads: 0,
    url: "https://github.com/zoonk/zoonk/pull/1",
    ...overrides,
  };
}

test("a PR whose checks passed and reviewers finished has nothing left", () => {
  expect(prProgress(facts())).toStrictEqual({ failed: [], problems: [], running: [] });
});

test("a required gate check that hasn't reported yet is still running, even when every reported check passed", () => {
  expect(
    prProgress(facts({ requiredChecks: ["code-quality", "vitest", "e2e-main"] })).running,
  ).toStrictEqual(["e2e-main (required, not reported yet)"]);
});

test("a check that isn't required still counts while it runs", () => {
  const progress = prProgress(
    facts({
      checks: [
        ...facts().checks,
        { name: "e2e (chromium 2/6)", outcome: "running", workflow: "E2E Tests (Main App)" },
      ],
    }),
  );

  expect(progress.running).toStrictEqual(["e2e (chromium 2/6)"]);
});

test("a workflow run with no job yet counts as running, and one with running jobs isn't named twice", () => {
  const progress = prProgress(
    facts({
      checks: [...facts().checks, { name: "e2e (build)", outcome: "running", workflow: "E2E" }],
      runningWorkflows: ["E2E", "Android App"],
    }),
  );

  expect(progress.running).toStrictEqual(["e2e (build)", 'workflow "Android App"']);
});

test("an AI reviewer still working keeps the PR running", () => {
  expect(prProgress(facts({ reviewersWorking: ["Codex"] })).running).toStrictEqual([
    "Codex review",
  ]);
});

test("failures, drafts, conflicts and unresolved threads are reported apart from running work", () => {
  const progress = prProgress(
    facts({
      checks: [{ name: "code-quality", outcome: "failed" }, ...facts().checks.slice(1)],
      conflicts: true,
      isDraft: true,
      unresolvedThreads: 2,
    }),
  );

  expect(progress.running).toStrictEqual([]);
  expect(progress.failed).toStrictEqual(["code-quality"]);
  expect(progress.problems).toHaveLength(3);
});
