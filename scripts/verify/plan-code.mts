import { basename, dirname, posix } from "node:path";
import {
  CODE,
  type PlanInput,
  type PlannedCheck,
  type Workspace,
  shellQuote,
} from "./plan-check.mts";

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

/** Test files a workspace's `test` config excludes, and the script whose config runs them. */
const OTHER_CONFIGS: Record<string, { pattern: RegExp; script: string; why: string }> = {
  api: {
    pattern: /\.integration\.test\.ts$/u,
    script: "test:workflow",
    why: "integration tests run the real Workflow runtime in their own config",
  },
};

function testCheck({
  id,
  input,
  paths,
  script,
  workspace,
}: {
  id: string;
  input: PlanInput;
  paths: string[];
  script: string;
  workspace: Workspace;
}): PlannedCheck {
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
    command: `${queued}pnpm --filter ${workspace.name} ${script} ${targets.map((target) => shellQuote(target)).join(" ")}`,
    evidence: "passed and failed counts; every failure fixed",
    id,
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

function testChecks(workspace: Workspace, paths: string[], input: PlanInput): PlannedCheck[] {
  const other = OTHER_CONFIGS[workspace.name];

  if (!other || !workspace.scripts.includes(other.script)) {
    return [testCheck({ id: `test:${workspace.name}`, input, paths, script: "test", workspace })];
  }

  const all = input.tracked.filter((path) => path.startsWith(`${workspace.dir}/`));
  const owned = all.filter((path) => other.pattern.test(path));
  const regular = all.filter((path) => !other.pattern.test(path));
  const ownTests = (path: string) => testsFor(path, new Set(owned), owned);
  const regularTests = (path: string) => testsFor(path, new Set(regular), regular);

  const main = paths.filter(
    (path) =>
      !other.pattern.test(path) && (regularTests(path).length > 0 || ownTests(path).length === 0),
  );

  const elsewhere = paths.filter(
    (path) =>
      other.pattern.test(path) ||
      ownTests(path).length > 0 ||
      (regularTests(path).length === 0 &&
        owned.some((test) => test.startsWith(`${dirname(path)}/`))),
  );

  const rest = { ...input, tracked: input.tracked.filter((path) => !other.pattern.test(path)) };

  return [
    ...(main.length > 0
      ? [
          testCheck({
            id: `test:${workspace.name}`,
            input: rest,
            paths: main,
            script: "test",
            workspace,
          }),
        ]
      : []),
    ...(elsewhere.length > 0
      ? [
          {
            ...testCheck({
              id: `${other.script}:${workspace.name}`,
              input: { ...input, tracked: owned },
              paths: elsewhere,
              script: other.script,
              workspace,
            }),
            why: other.why,
          },
        ]
      : []),
  ];
}

export function codeChecks(input: PlanInput, code: string[]): PlannedCheck[] {
  const sources = code.filter((path) => !ROOT_TESTS.test(path) && !E2E.test(path));

  const byWorkspace = Map.groupBy(
    sources.filter((path) => workspaceOf(path, input.workspaces)),
    (path) => workspaceOf(path, input.workspaces)?.name ?? "",
  );

  const touched = input.workspaces.filter((workspace) => byWorkspace.has(workspace.name));

  // Deleting a module breaks its importers, so a deletion typechecks; no test opens it.
  const typed = [...code, ...input.deleted.filter((path) => CODE.test(path))];

  const typechecked = input.workspaces.filter(
    (workspace) =>
      workspace.scripts.includes("typecheck") &&
      typed.some((path) => workspaceOf(path, input.workspaces) === workspace),
  );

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
    ...(typed.some((path) => path.startsWith("scripts/"))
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
            command: `pnpm exec vitest run ${rootTests.map((path) => shellQuote(path)).join(" ")}`,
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
      .flatMap((workspace) => testChecks(workspace, byWorkspace.get(workspace.name) ?? [], input)),
  ];
}
