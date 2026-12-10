import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export type Runner = {
  /** Commands from the checkout's root, run in order; the last one runs the test. */
  commands: { args: string[]; cwd: string }[];
  kind: "e2e-api" | "e2e-main" | "vitest";
};

const PLAYWRIGHT_REPORTER = resolve(import.meta.dirname, "prove-reporter-playwright.mts");
const VITEST_REPORTER = resolve(import.meta.dirname, "prove-reporter-vitest.mts");

function packageOf({ checkout, file }: { checkout: string; file: string }): string {
  for (let directory = dirname(join(checkout, file)); ; directory = dirname(directory)) {
    if (existsSync(join(directory, "package.json")) || directory === checkout) {
      return relative(checkout, directory);
    }
  }
}

/**
 * How one test runs in a checkout, by its path from the repository root: Main's and the API's
 * Playwright suites through their own launchers, anything else through its package's Vitest. Each
 * selects the test by its line, so no other test runs, with the prove reporter and no retries.
 */
export function runnerFor({
  checkout,
  file,
  line,
}: {
  checkout: string;
  file: string;
  line: number;
}): Runner | { problem: string } {
  if (/^apps\/(?:apple|android)\//u.test(file)) {
    return {
      problem:
        "pr:prove runs web tests. For the Apple or Android app, take the before side from `pnpm pr:prove base`'s checkout and adopt it with `pnpm pr:media adopt before`.",
    };
  }

  const e2e = /^apps\/(main|api)\/(e2e\/.+\.test\.ts)$/u.exec(file);
  const playwright = ["--reporter", PLAYWRIGHT_REPORTER, "--retries=0", "--workers=1"];

  if (e2e?.[1] === "main" && e2e[2]) {
    return {
      commands: [{ args: ["e2e:main", `${e2e[2]}:${line}`, ...playwright], cwd: "." }],
      kind: "e2e-main",
    };
  }

  if (e2e?.[1] === "api" && e2e[2]) {
    return {
      commands: [
        { args: ["--filter", "@zoonk/db", "db:setup:e2e"], cwd: "." },
        { args: ["exec", "turbo", "build:e2e", "--filter", "api"], cwd: "." },
        { args: ["e2e", `${e2e[2]}:${line}`, ...playwright], cwd: "apps/api" },
      ],
      kind: "e2e-api",
    };
  }

  if (!/\.test\.[cm]?[jt]sx?$/u.test(file)) {
    return { problem: `${file} isn't a test file.` };
  }

  const directory = packageOf({ checkout, file });
  const local = relative(directory, file);
  const workflow = /^apps\/api\/.+\.integration\.test\.ts$/u.test(file);

  return {
    commands: [
      { args: ["--filter", "@zoonk/db", "db:setup:test"], cwd: "." },
      {
        args: [
          "exec",
          "vitest",
          "run",
          `${local}:${line}`,
          ...(workflow ? ["--config", "vitest.workflow.config.mts"] : []),
          "--reporter",
          VITEST_REPORTER,
          "--retry=0",
        ],
        cwd: directory || ".",
      },
    ],
    kind: "vitest",
  };
}
