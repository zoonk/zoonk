import { basename, dirname, posix } from "node:path";
import { type PlanInput, type PlannedCheck, type Workspace } from "./plan-check.mts";

const TEST = /\.test\.[cm]?[jt]sx?$/u;
const ROOT_TESTS = /^(?:scripts|apps\/apple\/scripts|apps\/evals\/src)\//u;
const E2E = /^apps\/[^/]+\/e2e\//u;
const DATABASE_TESTS = new Set(["@zoonk/auth", "@zoonk/core", "api", "main"]);

const DATABASE =
  "the checkout's test database (in a new worktree run `pnpm worktree:setup --skip-install` first; no `.env` may name `zoonk`)";

function workspaceOf(path: string, workspaces: Workspace[]): Workspace | undefined {
  return workspaces.find((workspace) => path.startsWith(`${workspace.dir}/`));
}

function relative(path: string, workspace: Workspace): string {
  return posix.relative(workspace.dir, path);
}

function testsFor(path: string, tracked: Set<string>, all: string[]): string[] {
  if (TEST.test(path)) {
    return [path];
  }

  const stem = basename(path).replace(/\.[^.]+$/u, "");
  const folder = dirname(path);

  return all.filter(
    (other) =>
      tracked.has(other) &&
      dirname(other) === folder &&
      basename(other).startsWith(`${stem}.`) &&
      TEST.test(other),
  );
}

function testCheck(workspace: Workspace, paths: string[], input: PlanInput): PlannedCheck {
  const all = input.tracked.filter((path) => path.startsWith(`${workspace.dir}/`));
  const tracked = new Set(all);
  const tests = [...new Set(paths.flatMap((path) => testsFor(path, tracked, all)))];
  const untested = paths.filter((path) => testsFor(path, tracked, all).length === 0);
  const folders = [...new Set(untested.map((path) => relative(dirname(path), workspace)))];
  const covered = (target: string) => folders.some((folder) => target.startsWith(`${folder}/`));

  const targets = [...tests.map((path) => relative(path, workspace)), ...folders].filter(
    (target) => !covered(target),
  );

  const queued = folders.length > 0 ? "pnpm dev:queue " : "";
  const browser = tests.some((path) => path.includes(".browser.test."));

  return {
    command: `${queued}pnpm --filter ${workspace.name} test ${targets.join(" ")}`,
    evidence: "passed and failed counts; every failure fixed",
    id: `test:${workspace.name}`,
    kind: "command",
    needs: [
      ...(DATABASE_TESTS.has(workspace.name) ? [DATABASE] : []),
      ...(browser ? ["Chromium for browser tests"] : []),
    ],
    stage: "commit",
    why:
      folders.length > 0
        ? `no test sits beside ${untested.length} changed file(s), so this runs their folders' tests`
        : `${tests.length} test file(s) beside or among the changed files`,
  };
}

export function codeChecks(input: PlanInput, code: string[]): PlannedCheck[] {
  const sources = code.filter((path) => !ROOT_TESTS.test(path) && !E2E.test(path));

  const byWorkspace = Map.groupBy(
    sources.filter((path) => workspaceOf(path, input.workspaces)),
    (path) => workspaceOf(path, input.workspaces)?.name ?? "",
  );

  const touched = input.workspaces.filter((workspace) => byWorkspace.has(workspace.name));
  const typechecked = touched.filter((workspace) => workspace.scripts.includes("typecheck"));
  const scripts = code.filter((path) => ROOT_TESTS.test(path));

  const rootTests = [
    ...new Set(scripts.flatMap((path) => testsFor(path, new Set(input.tracked), input.tracked))),
  ];

  return [
    ...(typechecked.length > 0
      ? [
          {
            command: `pnpm turbo typecheck ${typechecked.map(({ dir, name }) => `--filter=${dir.startsWith("packages/") ? "..." : ""}${name}`).join(" ")}`,
            evidence: "exit 0, or each type error fixed",
            id: "typecheck",
            kind: "command" as const,
            needs: [],
            stage: "commit" as const,
            why: "`...` also typechecks the workspaces that import a changed package",
          },
        ]
      : []),
    ...(scripts.length > 0
      ? [
          {
            command: "pnpm exec tsrs --project scripts/tsconfig.json",
            evidence: "exit 0",
            id: "typecheck:scripts",
            kind: "command" as const,
            needs: [],
            stage: "commit" as const,
            why: "root scripts changed",
          },
        ]
      : []),
    ...(rootTests.length > 0
      ? [
          {
            command: `pnpm exec vitest run ${rootTests.join(" ")}`,
            evidence: "passed and failed counts",
            id: "test:scripts",
            kind: "command" as const,
            needs: [],
            stage: "commit" as const,
            why: "tests beside or among the changed scripts",
          },
        ]
      : []),
    ...touched
      .filter((workspace) => workspace.scripts.includes("test"))
      .map((workspace) => testCheck(workspace, byWorkspace.get(workspace.name) ?? [], input)),
  ];
}
