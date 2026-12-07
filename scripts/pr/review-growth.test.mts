import { expect, test } from "vitest";
import { changedLines, commitsAfter, generatedPatterns } from "./review-growth.mts";

test("generated files from .gitattributes don't count, by path or by file name", () => {
  const patterns = generatedPatterns(
    "# Lockfiles.\npnpm-lock.yaml linguist-generated=true\napps/evals/eval-results/**/*.json linguist-generated=true\n*.png binary\n",
  );

  expect(
    changedLines(
      [
        { changes: 900, filename: "pnpm-lock.yaml" },
        { changes: 66_000, filename: "apps/evals/eval-results/outputs/goal-tutor/luna.json" },
        { changes: 40, filename: "packages/core/src/plan.ts" },
        { changes: 12, filename: "apps/evals/src/tasks.json" },
      ],
      patterns,
    ),
  ).toBe(52);
});

test("only the branch's own commits after it was marked ready count", () => {
  const commits = [
    { committedDate: "2026-12-01T10:00:00Z", merge: false, oid: "before" },
    { committedDate: "2026-12-01T12:00:00Z", merge: true, oid: "merge" },
    { committedDate: "2026-12-01T13:00:00Z", merge: false, oid: "fix" },
  ];

  expect(commitsAfter(commits, "2026-12-01T11:00:00Z")).toStrictEqual(["fix"]);
});
