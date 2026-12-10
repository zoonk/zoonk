// `pnpm pr:prove` passes this file by its absolute path to Playwright on both sides, so a base
// checkout needs none of the prove code. It imports nothing outside Node, since it loads from another tree.
import { writeFileSync } from "node:fs";

type Location = { file: string; line: number };
type TestError = { location?: Location; message?: string; stack?: string };

type Step = {
  category: string;
  error?: TestError;
  parent?: Step;
  steps: Step[];
};

type TestCase = {
  location: Location;
  titlePath: () => string[];
};

type TestResult = {
  errors: TestError[];
  retry: number;
  status: string;
  steps: Step[];
};

const FRAME = /\(?((?:file:\/\/)?\/[^\s()]+?):(\d+):\d+\)?$/u;

function framesOf(error: TestError): Location[] {
  const fromStack = (error.stack ?? "").split("\n").flatMap((line) => {
    const match = FRAME.exec(line.trim());
    return match?.[1] && line.trim().startsWith("at ") ? [{ file: match[1], line: Number(match[2]) }] : [];
  });

  return error.location ? [error.location, ...fromStack] : fromStack;
}

function failedSteps(steps: Step[]): Step[] {
  return steps.flatMap((step) => [...(step.error ? [step] : []), ...failedSteps(step.steps)]);
}

function inSetup(step: Step | undefined): boolean {
  for (let current = step?.parent; current; current = current.parent) {
    if (current.category === "hook" || current.category === "fixture") {
      return true;
    }
  }

  return false;
}

export default class ProveReporter {
  private readonly tests = new Map<TestCase, unknown>();
  private readonly loadErrors: string[] = [];

  onError(error: TestError): void {
    this.loadErrors.push(error.message ?? "unknown error");
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const failed = failedSteps(result.steps);
    // The deepest failed matcher; an action timing out leaves only `pw:api` or `test.step` steps.
    const matcher = failed.findLast((step) => step.category === "expect");
    // titlePath: ["", project, file, ...describes, title]
    const titles = test.titlePath().slice(3);
    const previous = this.tests.get(test) as { attempts: number } | undefined;

    this.tests.set(test, {
      attempts: (previous?.attempts ?? 0) + 1,
      errors: result.errors.map((error) => ({
        assertion: Boolean(matcher) && result.status === "failed",
        frames: framesOf(error),
        inSetup: inSetup(matcher),
        message: error.message ?? "unknown error",
      })),
      file: test.location.file,
      status:
        result.status === "passed" ? "passed" : result.status === "skipped" ? "skipped" : "failed",
      titlePath: titles,
    });
  }

  onEnd(): void {
    const out = process.env.ZOONK_PROVE_REPORT;

    if (out) {
      writeFileSync(
        out,
        JSON.stringify({ loadErrors: this.loadErrors, tests: [...this.tests.values()] }, null, 2),
      );
    }
  }

  printsToStdio(): boolean {
    return false;
  }
}
