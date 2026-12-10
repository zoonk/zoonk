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

/** Main's E2E needs its launcher, which builds and starts the API and a no-spend live-call provider. */
export function runnerFor({
  checkout,
  file,
  line,
  title,
}: {
  checkout: string;
  file: string;
  line: number;
  title: string;
}): Runner | { problem: string } {
  if (/^apps\/(?:apple|android)\//u.test(file)) {
    return {
      problem:
        "pr:prove runs web tests. For the Apple or Android app, take the before side from `pnpm pr:prove base`'s checkout and adopt it with `pnpm pr:media adopt before`.",
    };
  }

  const e2e = /^apps\/(?<app>main|api)\/(?<spec>e2e\/.+\.test\.ts)$/u.exec(file)?.groups;
  const playwright = ["--reporter", PLAYWRIGHT_REPORTER, "--retries=0", "--workers=1"];

  if (e2e?.app === "main" && e2e.spec) {
    return {
      commands: [{ args: ["e2e:main", `${e2e.spec}:${line}`, ...playwright], cwd: "." }],
      kind: "e2e-main",
    };
  }

  if (e2e?.app === "api" && e2e.spec) {
    return {
      commands: [
        { args: ["--filter", "@zoonk/db", "db:setup:e2e"], cwd: "." },
        { args: ["exec", "turbo", "build:e2e", "--filter", "api"], cwd: "." },
        { args: ["e2e", `${e2e.spec}:${line}`, ...playwright], cwd: "apps/api" },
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
      // A warm base keeps the Prisma client of its last commit until it's generated again.
      { args: ["--filter", "@zoonk/db", "db:generate"], cwd: "." },
      { args: ["--filter", "@zoonk/db", "db:setup:test"], cwd: "." },
      {
        args: [
          "exec",
          "vitest",
          "run",
          local,
          // Browser mode can't select a test by its line, so Vitest gets the title instead.
          "--testNamePattern",
          `${title.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`)}$`,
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
