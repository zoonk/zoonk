import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "vitest";

function expectMachineReadable(audit: (...args: string[]) => string) {
  const report: unknown = JSON.parse(audit("--base", "main", "--json"));

  expect(report).toMatchObject({ base: "main", blocking: 0, items: [] });

  expect(report).toHaveProperty(
    "files",
    expect.arrayContaining(["apps/committed.txt", "apps/untracked.txt"]),
  );

  expect(audit("--base", "main", "--plan")).toContain(
    "`verify-diff`: `pnpm verify:diff --base main`",
  );
}

function fixtureRepo(root: string) {
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "commit.gpgsign=false",
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        ...args,
      ],
      { cwd: root },
    );

  const write = (name: string, content: string) => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  };

  const audit = (...args: string[]) =>
    execFileSync(process.execPath, [join(root, "scripts/verify/diff.mts"), ...args], {
      cwd: root,
      encoding: "utf8",
    });

  cpSync(import.meta.dirname, join(root, "scripts/verify"), { recursive: true });
  const json = "packages/utils/src/json.ts";
  cpSync(resolve(import.meta.dirname, "../..", json), join(root, json));
  symlinkSync(resolve(import.meta.dirname, "../../node_modules"), join(root, "node_modules"));
  git("init", "-q", "-b", "main");

  return { audit, git, write };
}

test("audits branch and working tree changes without changes from the base branch's tip", () => {
  const root = mkdtempSync(join(tmpdir(), "zoonk-diff-"));

  try {
    const { audit, git, write } = fixtureRepo(root);
    write(".gitignore", "/scripts/\n/packages/\n/node_modules\n");
    write("main.txt", "shared base\n");
    write("working.txt", "shared base\n");
    git("add", ".gitignore", "main.txt", "working.txt");
    git("commit", "-qm", "shared base");
    git("branch", "topic");

    write("main.txt", "new on main\n");
    git("commit", "-qam", "change on main");
    git("switch", "-q", "topic");

    write("apps/committed.txt", "committed change\n");
    git("add", "apps/committed.txt");
    git("commit", "-qm", "change on topic");
    write("apps/staged.txt", "staged change\n");
    git("add", "apps/staged.txt");
    write("working.txt", "unstaged change\n");
    write("apps/untracked.txt", "untracked change\n");

    expect(audit("--base", "main")).toContain("4 changed files");
    expect(audit()).toContain("3 changed files");

    expectMachineReadable(audit);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test("plans the contract checks when an API route moves away", () => {
  const root = mkdtempSync(join(tmpdir(), "zoonk-diff-"));

  try {
    const { audit, git, write } = fixtureRepo(root);
    const route = "apps/api/src/app/v1/catalog/route.ts";
    write(".gitignore", "/scripts/\n/packages/\n/node_modules\n");
    write(route, "export function GET() {\n  return new Response(null);\n}\n");
    git("add", ".gitignore", route);
    git("commit", "-qm", "route");

    write(
      "apps/api/src/lib/catalog.ts",
      "export function GET() {\n  return new Response(null);\n}\n",
    );

    git("rm", "-q", route);
    git("add", "apps/api/src/lib/catalog.ts");
    git("commit", "-qm", "move the route");

    expect(audit("--base", "HEAD~1", "--plan")).toContain("pnpm openapi:check");
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
