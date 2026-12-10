import { parseSync } from "oxc-parser";

/** One stack frame as a reporter saw it: a path, a `file://` URL or a dev-server URL. */
export type Frame = { file: string; line: number };

export type RunError = {
  /** A matcher failed (`expect`), as opposed to anything else that threw or timed out. */
  assertion: boolean;
  /** Playwright only: the failed matcher ran inside a hook or a fixture. */
  inSetup?: boolean;
  message: string;
  frames: Frame[];
};

export type RunTest = {
  attempts: number;
  errors: RunError[];
  file: string;
  status: "failed" | "passed" | "skipped";
  /** Describe blocks, then the test's own title. */
  titlePath: string[];
};

/** What `prove-reporter-playwright.mts` and `prove-reporter-vitest.mts` write for one side. */
export type SideReport = { loadErrors: string[]; tests: RunTest[] };

export type TestCase = {
  bodyEnd: number;
  bodyStart: number;
  /** Lines of each `expect` call in the test's own callback. */
  expectLines: number[];
  /**
   * Lines of the `expect` calls every passing run reaches: none sits in a loop, a branch, a `try`
   * or a nested function (a `test.step` body included, since `step.skip` can end it), and no
   * `return` comes before it.
   */
  straightLines: number[];
  line: number;
  titlePath: string[];
};

type Node = { [key: string]: unknown; end: number; start: number; type: string };

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && "type" in value && "start" in value;
}

function children(node: Node): Node[] {
  return Object.values(node).flatMap((value) =>
    Array.isArray(value) ? value.filter((item) => isNode(item)) : isNode(value) ? [value] : [],
  );
}

function calleeNames(callee: unknown): string[] {
  if (!isNode(callee)) {
    return [];
  }

  if (callee.type === "Identifier" && typeof callee.name === "string") {
    return [callee.name];
  }

  if (callee.type === "MemberExpression" && isNode(callee.property)) {
    return [...calleeNames(callee.object), ...calleeNames(callee.property)];
  }

  return [];
}

const TEST_NAMES = new Set(["it", "test"]);
const TEST_MODIFIERS = new Set(["concurrent", "fails", "fixme", "only", "sequential", "skip"]);
const DESCRIBE_MODIFIERS = new Set(["concurrent", "only", "parallel", "sequential", "serial", "skip"]);

function kindOf(callee: unknown): "describe" | "test" | undefined {
  const [first, ...rest] = calleeNames(callee);

  if (first === "describe" && rest.every((name) => DESCRIBE_MODIFIERS.has(name))) {
    return "describe";
  }

  if (first === "test" && rest[0] === "describe" && rest.slice(1).every((n) => DESCRIBE_MODIFIERS.has(n))) {
    return "describe";
  }

  if (first && TEST_NAMES.has(first) && rest.every((name) => TEST_MODIFIERS.has(name))) {
    return "test";
  }

  return undefined;
}

function title(argument: unknown): string | undefined {
  if (!isNode(argument)) {
    return undefined;
  }

  if (argument.type === "Literal" && typeof argument.value === "string") {
    return argument.value;
  }

  if (
    argument.type === "TemplateLiteral" &&
    Array.isArray(argument.expressions) &&
    argument.expressions.length === 0 &&
    Array.isArray(argument.quasis)
  ) {
    const [quasi] = argument.quasis;
    const value = isNode(quasi) ? quasi.value : undefined;
    return typeof value === "object" && value !== null && "cooked" in value
      ? String(value.cooked)
      : undefined;
  }

  return undefined;
}

const BRANCHES = new Set([
  "CatchClause",
  "ConditionalExpression",
  "DoWhileStatement",
  "ForInStatement",
  "ForOfStatement",
  "ForStatement",
  "IfStatement",
  "LogicalExpression",
  "SwitchStatement",
  "TryStatement",
  "WhileStatement",
]);

const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"]);

function isExpectCall(node: Node): boolean {
  return node.type === "CallExpression" && calleeNames(node.callee)[0] === "expect";
}

function lineAt(starts: number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if ((starts[middle] ?? 0) <= offset) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return low + 1;
}

/**
 * Every `it`/`test` call with a literal title in a test file, with its describe titles and the
 * lines its own callback spans. A hook's lines fall outside every test's callback.
 */
export function findTestCases(path: string, source: string): TestCase[] {
  const { errors, program } = parseSync(path, source);

  if (errors.length > 0) {
    throw new Error(`${path} doesn't parse: ${errors[0]?.message ?? "unknown error"}`);
  }

  const starts = [0, ...[...source.matchAll(/\n/gu)].map((match) => match.index + 1)];
  const cases: TestCase[] = [];

  type Found = { line: number; straight: boolean };

  /** `straight` turns false below a branch or a nested function. */
  function findExpects(node: Node, straight: boolean): Found[] {
    const own = isExpectCall(node) ? [{ line: lineAt(starts, node.start), straight }] : [];
    const below = straight && !BRANCHES.has(node.type) && !FUNCTIONS.has(node.type);
    return [...own, ...children(node).flatMap((child) => findExpects(child, below))];
  }

  function returnLines(node: Node, top: boolean): number[] {
    const own = node.type === "ReturnStatement" ? [lineAt(starts, node.start)] : [];
    return [
      ...own,
      ...children(node).flatMap((child) =>
        FUNCTIONS.has(child.type) && !top ? [] : returnLines(child, false),
      ),
    ];
  }

  function visit(node: Node, describes: string[]) {
    if (node.type === "CallExpression" && Array.isArray(node.arguments)) {
      const kind = kindOf(node.callee);
      const name = title(node.arguments[0]);
      const callback = node.arguments.find(
        (argument): argument is Node =>
          isNode(argument) &&
          (argument.type === "ArrowFunctionExpression" || argument.type === "FunctionExpression"),
      );

      if (kind && name !== undefined && callback) {
        if (kind === "test") {
          const found = findExpects(callback.body as Node, true);
          const firstReturn = Math.min(...returnLines(callback.body as Node, true));

          cases.push({
            bodyEnd: lineAt(starts, callback.end - 1),
            bodyStart: lineAt(starts, callback.start),
            expectLines: [...new Set(found.map(({ line }) => line))],
            straightLines: [
              ...new Set(
                found
                  .filter(({ line, straight }) => straight && line < firstReturn)
                  .map(({ line }) => line),
              ),
            ],
            line: lineAt(starts, node.start),
            titlePath: [...describes, name],
          });
          return;
        }

        for (const child of children(callback)) {
          visit(child, [...describes, name]);
        }

        return;
      }
    }

    for (const child of children(node)) {
      visit(child, describes);
    }
  }

  visit(program as unknown as Node, []);
  return cases;
}

function framePath(file: string): string {
  const raw = file.startsWith("file://") ? new URL(file).pathname : file;
  const path = /^https?:\/\//u.test(raw) ? new URL(raw).pathname : raw;
  return decodeURIComponent(path.replace(/[?#].*$/u, "").replace(/^\/@fs\//u, "/"));
}

/**
 * Whether a frame points into the test file at `relativePath` (from the repository root), in
 * whichever checkout ran it. A browser test's frame is a URL relative to its package's root.
 */
export function isFrameIn(frame: Frame, relativePath: string): boolean {
  const path = framePath(frame.file);
  const target = `/${relativePath}`;
  return path.endsWith(target) || (path.startsWith("/") && path.includes("/", 1) && target.endsWith(path));
}

export function sameTitle(first: string[], second: string[]): boolean {
  return first.length === second.length && first.every((part, index) => part === second[index]);
}

/** Why a test file and title can't be proved before anything runs, or the case and its line. */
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
    ? cases.filter((candidate) => candidate.titlePath.join(" ").includes(grep))
    : cases;

  if (matching.length !== 1) {
    const list = (grep ? matching : cases).map((each) => `  ${each.line}: ${each.titlePath.join(" > ")}`);

    return {
      problem: [
        matching.length === 0
          ? `No test in ${relativePath} matches${grep ? ` "${grep}"` : ""}.`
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
        ? `"${name}" checks the bug at line ${only.expectLines[0]}, which not every run reaches (a loop, a branch, a try or a helper), so a pass on this branch wouldn't show it ran. Assert it in a straight line of the test's body.`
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

/** How the selected test ended on one side, judged against the line that must fail. */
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
    (test) => isFrameIn({ file: test.file, line: 0 }, relativePath) && sameTitle(test.titlePath, testCase.titlePath),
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
    return { kind: "passed" };
  }

  const [error, ...others] = test.errors;

  if (!error) {
    return { kind: "stopped", reason: "the test failed without an error" };
  }

  if (others.length > 0) {
    return { kind: "stopped", reason: `the test failed with ${test.errors.length} errors: ${firstLine(error.message)}` };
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

  if (frame.line !== line) {
    return {
      kind: "stopped",
      reason: `line ${frame.line} failed before line ${line} could check the bug: ${firstLine(error.message)}`,
    };
  }

  return { error, kind: "failed", line: frame.line };
}

export function firstLine(text: string): string {
  return (
    text
      .replace(/\u001b\[[0-9;]*m/gu, "")
      .split("\n")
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
