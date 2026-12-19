import { expect, test } from "vitest";
import { publicTextProblem } from "./public-text.mts";

test("preserves technical evidence and a minimal invented example", () => {
  expect(
    publicTextProblem(`
Toy example — A visits twice and B once. The list shows A and B.
HTTP 502 on pnpm@12.0.1. Median 92 ms → 46 ms (−50%) across 7 runs.
SQL statements 8 → 2. 16 KiB. Artifact retention: 7 days.
Use fixture@zoonk.test and demo@example.invalid. See security@zoonk.com.
git clone git@github.com:example/demo.git
this@LiveCallTest.task loads today@2x.png. iOS 18 users, conversion to 16 kHz.
`),
  ).toBeNull();
});

test("checks the data beneath a metric heading, not unrelated numbers in another column", () => {
  const header = "| Day | Learners |\n| :--- | ---: |";

  expect(publicTextProblem(`${header}\n| 1 | none |\n| 2 | **1** |`)).toContain("business");
  expect(publicTextProblem(`${header}\n| 1 | none |`)).toBeNull();
});
