import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const GUARD = join(import.meta.dirname, "guard-pr-push.mts");

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", ["-C", cwd, ...args], { stdio: "ignore" });
}

function commit(cwd: string, message: string): void {
  git(
    cwd,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@t",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    message,
  );
}

function checkout(): string {
  const root = mkdtempSync(join(tmpdir(), "guard-pr-push-"));
  const remote = join(root, "remote.git");
  const work = join(root, "work");

  execFileSync("git", ["init", "-q", "--bare", remote]);
  execFileSync("git", ["clone", "-q", remote, work], { stdio: "ignore" });
  git(work, "checkout", "-q", "-b", "task");
  commit(work, "a");

  return work;
}

function createPullRequest(cwd: string, toolInput: Record<string, unknown> = {}) {
  return spawnSync(process.execPath, [GUARD], {
    encoding: "utf8",
    input: JSON.stringify({
      cwd,
      hook_event_name: "PreToolUse",
      tool_input: { body: "Body", title: "Title", ...toolInput },
      tool_name: "mcp__t3-code__pull_request_create",
    }),
  });
}

test("blocks opening a PR for a branch that was never pushed, and allows it once pushed", () => {
  const work = checkout();

  expect(createPullRequest(work).status).toBe(2);

  git(work, "push", "-q", "-u", "origin", "HEAD");

  expect(createPullRequest(work).status).toBe(0);
});

test("blocks opening a PR while commits are left to push", () => {
  const work = checkout();

  git(work, "push", "-q", "-u", "origin", "HEAD");
  commit(work, "b");

  const result = createPullRequest(work);

  expect(result.status).toBe(2);
  expect(result.stderr).toContain("git push -u origin HEAD");
});

test("allows a private PR, whose branch never reaches origin", () => {
  expect(createPullRequest(checkout(), { private: true }).status).toBe(0);
});
