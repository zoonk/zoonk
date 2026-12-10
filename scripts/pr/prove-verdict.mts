import { stripVTControlCharacters } from "node:util";
import { type TestCase, sameTitle, titleText } from "./prove-cases.mts";

/** One stack frame as a reporter saw it: a path, a `file://` URL or a dev-server URL. */
type Frame = { file: string; line: number };

export type RunError = {
  /** A matcher failed, not an action, a timeout or something thrown while computing its value. */
  assertion: boolean;
  /** Playwright only: the failed matcher ran inside a hook or a fixture. */
  inSetup?: boolean;
  /** Playwright only: the test's own timeout, which cuts short a matcher that was still waiting. */
  timeout?: boolean;
  diff?: string;
  message: string;
  frames: Frame[];
};

type RunTest = {
  attempts: number;
  errors: RunError[];
  file: string;
  status: "failed" | "passed" | "skipped";
  titlePath: string[];
};

/** What `prove-reporter-playwright.mts` and `prove-reporter-vitest.mts` write for one side. */
export type SideReport = { loadErrors: string[]; tests: RunTest[] };

function framePath(file: string): string {
  const raw = file.startsWith("file://") ? new URL(file).pathname : file;
  const path = /^https?:\/\//u.test(raw) ? new URL(raw).pathname : raw;
  return decodeURIComponent(path.replace(/[?#].*$/u, "").replace(/^\/@fs\//u, "/"));
}

/** A browser test's frame is a dev-server URL relative to its package's root. */
function isFrameIn(frame: Frame, relativePath: string): boolean {
  const path = framePath(frame.file);
  const target = `/${relativePath}`;

  return (
    path.endsWith(target) ||
    (path.startsWith("/") && path.includes("/", 1) && target.endsWith(path))
  );
}

export function selectCase({
  assertLine,
  cases,
  grep,
  relativePath,
}: {
  assertLine?: number;
  cases: TestCase[];
  grep?: string;
  relativePath: string;
}): { case: TestCase; line: number } | { problem: string } {
  const matching = grep
    ? cases.filter((candidate) => titleText(candidate.titlePath).includes(grep))
    : cases;

  if (matching.length !== 1) {
    const list = (grep ? matching : cases).map(
      (each) => `  ${each.line}: ${titleText(each.titlePath)}`,
    );

    return {
      problem: [
        matching.length === 0
          ? `No test in ${relativePath} matches${grep ? ` "${grep}"` : ""}. A test whose title isn't a plain string, such as an it.each row, can't be picked: write a one-off test for the case.`
          : `${matching.length} tests in ${relativePath} match${grep ? ` "${grep}"` : ""}: name one with -t.`,
        ...list,
      ].join("\n"),
    };
  }

  const [only] = matching;

  if (!only) {
    return { problem: `No test in ${relativePath}.` };
  }

  const name = only.titlePath.at(-1);

  if (assertLine !== undefined) {
    if (assertLine < only.bodyStart || assertLine > only.bodyEnd) {
      return {
        problem: `--assert-line ${assertLine} is outside "${name}" (lines ${only.bodyStart}-${only.bodyEnd}).`,
      };
    }

    if (!only.expectLines.includes(assertLine)) {
      return {
        problem: `Line ${assertLine} of "${name}" doesn't start an expect. Its expects start on lines ${only.expectLines.join(", ")}.`,
      };
    }

    return only.straightLines.includes(assertLine)
      ? { case: only, line: assertLine }
      : {
          problem: `Line ${assertLine} of "${name}" isn't an expect every run reaches (it sits in a loop, a branch, a try or a helper, or after a return), so a pass on this branch wouldn't show it ran. Assert the bug in a straight line of the test's body${only.straightLines.length > 0 ? `; those lines are ${only.straightLines.join(", ")}` : ""}.`,
        };
  }

  const [sole] = only.straightLines;

  if (only.expectLines.length === 1 && sole !== undefined) {
    return { case: only, line: sole };
  }

  return {
    problem: [
      only.expectLines.length === 1
        ? `"${name}" checks the bug at line ${only.expectLines[0]}, which not every run reaches (it sits in a loop, a branch, a try or a helper, or after a return), so a pass on this branch wouldn't show it ran. Assert it in a straight line of the test's body.`
        : `"${name}" has ${only.expectLines.length === 0 ? "no expect of its own" : `${only.expectLines.length} expects`}: name the line that checks the bug with --assert-line, so a setup check failing first can't read as proof.`,
      only.straightLines.length > 0 && only.expectLines.length !== 1
        ? `  lines every run reaches: ${only.straightLines.join(", ")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export type SideOutcome =
  | { kind: "passed" }
  | { error: RunError; kind: "failed"; line: number }
  | { kind: "stopped"; reason: string };

/** A failure is proof only when the one error it ended with is the named line's matcher failing. */
function judgeFailure({
  line,
  relativePath,
  test,
  testCase,
}: {
  line: number;
  relativePath: string;
  test: RunTest;
  testCase: TestCase;
}): SideOutcome {
  // The test's timeout only says a matcher was still waiting; that matcher's own error follows it.
  const cutShort = test.errors.filter((each) => !each.timeout);
  const [error, ...others] = cutShort.length > 0 ? cutShort : test.errors;

  if (!error) {
    return { kind: "stopped", reason: "the test failed without an error" };
  }

  if (others.length > 0) {
    return {
      kind: "stopped",
      reason: `the test failed with ${others.length + 1} errors: ${firstLine(error.message)}`,
    };
  }

  const frame = error.frames.find((candidate) => isFrameIn(candidate, relativePath));

  if (!error.assertion || error.inSetup) {
    return {
      kind: "stopped",
      reason: `it stopped before its assertion${frame ? ` at line ${frame.line}` : ""}: ${firstLine(error.message)}`,
    };
  }

  if (!frame || frame.line < testCase.bodyStart || frame.line > testCase.bodyEnd) {
    return {
      kind: "stopped",
      reason: `an assertion outside the test's body failed${frame ? ` (line ${frame.line})` : ""}: ${firstLine(error.message)}`,
    };
  }

  if (frame.line < line || frame.line > (testCase.expectEnds[line] ?? line)) {
    return {
      kind: "stopped",
      reason: `line ${frame.line} failed before line ${line} could check the bug: ${firstLine(error.message)}`,
    };
  }

  return { error, kind: "failed", line };
}

export function judgeSide({
  line,
  relativePath,
  report,
  testCase,
}: {
  line: number;
  relativePath: string;
  report: SideReport;
  testCase: TestCase;
}): SideOutcome {
  const ran = report.tests.filter(
    (test) =>
      isFrameIn({ file: test.file, line: 0 }, relativePath) &&
      sameTitle(test.titlePath, testCase.titlePath),
  );

  if (ran.length === 0) {
    const loaded = report.loadErrors.at(0);

    return {
      kind: "stopped",
      reason: loaded ? `the file didn't load: ${loaded}` : "the test didn't run",
    };
  }

  if (ran.length > 1) {
    return { kind: "stopped", reason: `the test ran ${ran.length} times (more than one project?)` };
  }

  const [test] = ran;

  if (!test || test.status === "skipped") {
    return { kind: "stopped", reason: "the test was skipped" };
  }

  if (test.attempts > 1) {
    return { kind: "stopped", reason: `the test took ${test.attempts} attempts` };
  }

  if (test.status === "passed") {
    const [suiteError] = report.loadErrors;

    return suiteError
      ? {
          kind: "stopped",
          reason: `the test passed, then its file failed: ${firstLine(suiteError)}`,
        }
      : { kind: "passed" };
  }

  return judgeFailure({ line, relativePath, test, testCase });
}

function plain(text: string): string[] {
  return stripVTControlCharacters(text)
    .split("\n")
    .map((line) => line.trimEnd());
}

const DETAIL_LINES = 12;

/**
 * What the failed matcher saw, for the reader of the proof: the first line of its message, then
 * Vitest's changed diff lines or Playwright's Expected and Received lines.
 */
export function failureDetail(error: Pick<RunError, "diff" | "message">): string[] {
  const changed = plain(error.diff ?? "").filter((line) => /^\s*[-+] /u.test(line));

  const said = plain(error.message)
    .slice(1)
    .filter((line) => /^\s*(?:Expected|Received|Locator|Timeout|Error)\b/u.test(line));

  return [firstLine(error.message), ...changed, ...said].slice(0, DETAIL_LINES);
}

function firstLine(text: string): string {
  return (
    plain(text)
      .map((line) => line.trim())
      .find(Boolean) ?? ""
  );
}

export type Verdict =
  | { exit: 0; base: Extract<SideOutcome, { kind: "failed" }> }
  | { exit: 1 | 3; reason: string };

/** Proven only when the named line fails on base and the whole test passes on head. */
export function verdictOf({ base, head }: { base: SideOutcome; head: SideOutcome }): Verdict {
  if (head.kind === "stopped") {
    return { exit: 3, reason: `On this branch, ${head.reason}.` };
  }

  if (head.kind === "failed") {
    return { exit: 1, reason: `It still fails on this branch: ${firstLine(head.error.message)}` };
  }

  if (base.kind === "stopped") {
    return { exit: 3, reason: `On the base, ${base.reason}.` };
  }

  if (base.kind === "passed") {
    return { exit: 1, reason: "It passes on the base too, so it doesn't show the bug." };
  }

  return { base, exit: 0 };
}
