import { describe, expect, it, test } from "vitest";
import { type TestCase, findTestCases } from "./prove-cases.mts";
import {
  type RunError,
  type SideReport,
  failureDetail,
  judgeSide,
  selectCase,
  verdictOf,
} from "./prove-verdict.mts";

const FILE = "apps/main/e2e/answers.test.ts";

const SOURCE = `import { expect, test } from "./fixtures";

test.describe(\`answers\`, () => {
  test.beforeEach(async ({ page }) => {
    await expect(page).toHaveTitle("Zoonk");
  });

  test("saves the fourth answer", async ({ page }) => {
    await page.goto("/lesson");
    await expect(page.getByText("Ready")).toBeVisible();
    await page.getByRole("button", { name: "Save" }).click();
    await expect
      .element(page.getByText("4 saved"))
      .toBeVisible();
  });

  test("checks every map", () => {
    for (const id of mapIds()) {
      expect(maps[id]).toBeDefined();
    }
  });

  test("returns early", () => {
    if (skip()) return;
    expect(1).toBe(1);
  });
});

describe(helper.name, () => {
  it("has one expect", () => {
    expect(total()).toBe(4);
  });
});

test("declares a helper with its own return", () => {
  function first(items) {
    return items[0];
  }

  expect(first([4])).toBe(4);
});
`;

const cases = findTestCases(FILE, SOURCE);

function caseNamed(title: string): TestCase {
  const found = cases.find((each) => each.titlePath.at(-1) === title);

  if (!found) {
    throw new Error(`No case ${title}`);
  }

  return found;
}

describe("choosing the line that must fail", () => {
  it("a test with one straight expect needs no line", () => {
    expect(selectCase({ cases, grep: "has one expect", relativePath: FILE })).toMatchObject({
      line: 31,
    });
  });

  it("a test with several expects needs the line named, so a setup check can't pass for proof", () => {
    expect(selectCase({ cases, grep: "fourth answer", relativePath: FILE })).toMatchObject({
      problem: expect.stringContaining("--assert-line"),
    });

    expect(
      selectCase({ assertLine: 12, cases, grep: "fourth answer", relativePath: FILE }),
    ).toMatchObject({ line: 12 });
  });

  it("a return inside a helper the test declares doesn't end the test", () => {
    expect(selectCase({ cases, grep: "declares a helper", relativePath: FILE })).toMatchObject({
      line: 40,
    });
  });

  it("an expect a passing run may skip is refused: in a loop, or after an early return", () => {
    expect(selectCase({ cases, grep: "checks every map", relativePath: FILE })).toMatchObject({
      problem: expect.stringContaining("not every run reaches"),
    });

    expect(selectCase({ cases, grep: "returns early", relativePath: FILE })).toMatchObject({
      problem: expect.stringContaining("after a return"),
    });
  });

  it("a line that starts no expect is refused, naming the ones that do", () => {
    expect(
      selectCase({ assertLine: 11, cases, grep: "fourth answer", relativePath: FILE }),
    ).toMatchObject({ problem: expect.stringContaining("start on lines 10, 12") });
  });

  it("a title that matches several tests is refused, listing them", () => {
    expect(selectCase({ cases, grep: "s", relativePath: FILE })).toMatchObject({
      problem: expect.stringContaining("tests in"),
    });
  });
});

function report(errors: RunError[], status: "failed" | "passed" = "failed"): SideReport {
  return {
    loadErrors: [],
    tests: [
      {
        attempts: 1,
        errors,
        file: `/elsewhere/checkout/${FILE}`,
        status,
        titlePath: ["answers", "saves the fourth answer"],
      },
    ],
  };
}

function failure(line: number, overrides: Partial<RunError> = {}): RunError {
  return { assertion: true, frames: [{ file: `/x/${FILE}`, line }], message: "boom", ...overrides };
}

describe("judging the base's failure", () => {
  const testCase = caseNamed("saves the fourth answer");

  const judge = (sideReport: SideReport) =>
    judgeSide({ line: 12, relativePath: FILE, report: sideReport, testCase });

  it("the named expect failing anywhere in its statement is proof", () => {
    expect(judge(report([failure(14)]))).toMatchObject({ kind: "failed", line: 12 });
  });

  it("an earlier expect failing first is not", () => {
    expect(judge(report([failure(10)]))).toMatchObject({
      kind: "stopped",
      reason: expect.stringContaining("line 10 failed before line 12"),
    });
  });

  it("a hook's expect is not, though the runner reports it on the test", () => {
    expect(judge(report([failure(5)]))).toMatchObject({ kind: "stopped" });
    expect(judge(report([failure(12, { inSetup: true })]))).toMatchObject({ kind: "stopped" });
  });

  it("the named matcher still waiting when the test timed out is proof, and an action is not", () => {
    const timedOut = failure(12, { assertion: false, frames: [], timeout: true });

    expect(judge(report([timedOut, failure(12)]))).toMatchObject({ kind: "failed" });

    expect(judge(report([timedOut, failure(12, { assertion: false })]))).toMatchObject({
      kind: "stopped",
    });
  });

  it("an action that timed out is not", () => {
    expect(judge(report([failure(12, { assertion: false })]))).toMatchObject({ kind: "stopped" });
  });

  it("a pass whose file then fails, such as in afterAll, is not a pass", () => {
    const passed = report([], "passed");

    expect(judge({ ...passed, loadErrors: ["database cleanup failed"] })).toMatchObject({
      kind: "stopped",
      reason: expect.stringContaining("database cleanup failed"),
    });
  });

  it("a file that didn't load is not, and says why", () => {
    expect(judge({ loadErrors: ["Cannot find module './new-fixture'"], tests: [] })).toMatchObject({
      kind: "stopped",
      reason: expect.stringContaining("new-fixture"),
    });
  });

  it("a frame in a browser URL points at the file", () => {
    const browser = failure(13, {
      frames: [{ file: "http://localhost:63315/e2e/answers.test.ts?import", line: 13 }],
    });

    expect(judge(report([browser]))).toMatchObject({ kind: "failed" });
  });

  it("a retried or skipped test is not", () => {
    const retried = report([failure(12)]);
    retried.tests[0] = { ...retried.tests[0]!, attempts: 2 };

    expect(judge(retried)).toMatchObject({ kind: "stopped" });

    expect(
      judge({ ...report([]), tests: [{ ...report([]).tests[0]!, status: "skipped" }] }),
    ).toMatchObject({ kind: "stopped" });
  });
});

describe("the verdict", () => {
  const failed = { error: failure(12), kind: "failed", line: 12 } as const;

  it("proven only when the base fails at the line and this branch passes", () => {
    expect(verdictOf({ base: failed, head: { kind: "passed" } })).toMatchObject({ exit: 0 });

    expect(verdictOf({ base: { kind: "passed" }, head: { kind: "passed" } })).toMatchObject({
      exit: 1,
    });

    expect(verdictOf({ base: failed, head: failed })).toMatchObject({ exit: 1 });

    expect(
      verdictOf({ base: { kind: "stopped", reason: "x" }, head: { kind: "passed" } }),
    ).toMatchObject({ exit: 3 });
  });
});

test("the detail keeps what the matcher expected and received, without colors", () => {
  expect(
    failureDetail({
      diff: '\u001B[32m- Expected\u001B[39m\n\u001B[31m+ Received\u001B[39m\n\n  Object {\n-   "saved": 4,\n+   "saved": 1,\n  }',
      message: "expected { saved: 1 } to match object { saved: 4 }",
    }),
  ).toStrictEqual([
    "expected { saved: 1 } to match object { saved: 4 }",
    "- Expected",
    "+ Received",
    '-   "saved": 4,',
    '+   "saved": 1,',
  ]);
});
