// `pnpm pr:prove` passes this file by its absolute path to Playwright on both sides, so a base
// checkout needs none of the prove code. It imports nothing outside Node, since it loads from another tree.
import { writeFileSync } from "node:fs";

type Location = { file: string; line: number };
type TestError = { location?: Location; message?: string; stack?: string };
type Step = { category: string; error?: TestError; parent?: Step; steps: Step[] };
type TestCase = { location: Location; titlePath: () => string[] };
type TestResult = { errors: TestError[]; status: string; steps: Step[] };

type Reported = {
  attempts: number;
  errors: unknown[];
  file: string;
  status: "failed" | "passed" | "skipped";
  titlePath: string[];
};

const FRAME = /\(?(?<file>(?:file:\/\/)?\/[^\s()]+?):(?<line>\d+):\d+\)?$/u;
const TEST_TIMEOUT = /Test timeout of \d+ms exceeded/u;

function framesOf(error: TestError): Location[] {
  const fromStack = (error.stack ?? "").split("\n").flatMap((line) => {
    const frame = line.trim().startsWith("at ") ? FRAME.exec(line.trim())?.groups : undefined;
    return frame?.file ? [{ file: frame.file, line: Number(frame.line) }] : [];
  });

  return error.location ? [error.location, ...fromStack] : fromStack;
}

function failedSteps(steps: Step[]): Step[] {
  return steps.flatMap((step) => [...(step.error ? [step] : []), ...failedSteps(step.steps)]);
}

function inSetup(step: Step): boolean {
  for (let current = step.parent; current; current = current.parent) {
    if (current.category === "hook" || current.category === "fixture") {
      return true;
    }
  }

  return false;
}

function statusOf(status: string): Reported["status"] {
  if (status === "passed" || status === "skipped") {
    return status;
  }

  return "failed";
}

/**
 * Each error with whether a failed `expect` step threw it (an action that timed out comes from a
 * `pw:api` step instead), and whether it's the test's own timeout, which cuts short whatever matcher
 * was still waiting: that matcher's error comes with it.
 */
function errorsOf(result: TestResult) {
  const matchers = failedSteps(result.steps).filter((step) => step.category === "expect");

  return result.errors.map((error) => {
    const matcher = matchers.find((step) => step.error?.message === error.message);

    return {
      assertion: Boolean(matcher),
      frames: framesOf(error),
      inSetup: matcher ? inSetup(matcher) : false,
      message: error.message ?? "unknown error",
      timeout: TEST_TIMEOUT.test(error.message ?? ""),
    };
  });
}

/** @public Playwright loads it by its path. */
export default class ProveReporter {
  private readonly loadErrors: string[] = [];
  private readonly tests = new Map<TestCase, Reported>();

  onError(error: TestError): void {
    this.loadErrors.push(error.message ?? "unknown error");
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    this.tests.set(test, {
      attempts: (this.tests.get(test)?.attempts ?? 0) + 1,
      errors: errorsOf(result),
      file: test.location.file,
      status: statusOf(result.status),
      // titlePath: ["", project, file, ...describes, title]
      titlePath: test.titlePath().slice(3),
    });
  }

  onEnd(): void {
    const out = process.env.ZOONK_PROVE_REPORT;

    if (out) {
      const tests = [...this.tests.values()];
      writeFileSync(out, JSON.stringify({ loadErrors: this.loadErrors, tests }, null, 2));
    }
  }

  // oxlint-disable-next-line class-methods-use-this -- Playwright asks the reporter instance.
  printsToStdio(): boolean {
    return false;
  }
}
