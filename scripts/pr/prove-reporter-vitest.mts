// `pnpm pr:prove` passes this file by its absolute path to Vitest on both sides, so a base checkout
// needs none of the prove code. It imports nothing outside Node, since it loads from another tree.
import { writeFileSync } from "node:fs";

type Stack = { file: string; line: number };

type ErrorLike = {
  diff?: string;
  message?: string;
  name?: string;
  stack?: string;
  stacks?: Stack[];
};

type Case = {
  module: { moduleId: string };
  name: string;
  parent: { name?: string; parent?: unknown; type: string };
  diagnostic: () => { retryCount?: number } | undefined;
  result: () => { errors?: ErrorLike[]; state: string };
};

type Module = { errors: () => ErrorLike[]; moduleId: string };

function titlePath(test: Case): string[] {
  const names = [test.name];
  let parent: unknown = test.parent;

  while (
    typeof parent === "object" &&
    parent !== null &&
    "type" in parent &&
    parent.type === "suite" &&
    "name" in parent
  ) {
    names.unshift(String(parent.name));
    parent = "parent" in parent ? parent.parent : undefined;
  }

  return names;
}

function framesOf(error: ErrorLike): Stack[] {
  return (error.stacks ?? []).map(({ file, line }) => ({ file, line }));
}

/** @public Vitest loads it by its path. */
export default class ProveReporter {
  private readonly tests: unknown[] = [];

  onTestCaseResult(test: Case): void {
    const result = test.result();
    const state = result.state === "pending" ? "skipped" : result.state;

    this.tests.push({
      attempts: (test.diagnostic()?.retryCount ?? 0) + 1,
      errors: (result.errors ?? []).map((error) => ({
        // `expect.element` gives up with its locator's error instead of an AssertionError.
        assertion:
          error.name === "AssertionError" ||
          (error.message ?? "").startsWith("Cannot find element with locator"),
        diff: error.diff,
        frames: framesOf(error),
        message: error.message ?? error.stack ?? "unknown error",
      })),
      file: test.module.moduleId,
      status: state === "passed" || state === "failed" ? state : "skipped",
      titlePath: titlePath(test),
    });
  }

  onTestRunEnd(modules: readonly Module[], unhandled: readonly ErrorLike[]): void {
    const loadErrors = [
      ...modules.flatMap((module) => module.errors().map((error) => error.message ?? "")),
      ...unhandled.map((error) => `unhandled: ${error.message ?? ""}`),
    ];

    const out = process.env.ZOONK_PROVE_REPORT;

    if (out) {
      writeFileSync(out, JSON.stringify({ loadErrors, tests: this.tests }, null, 2));
    }
  }
}
