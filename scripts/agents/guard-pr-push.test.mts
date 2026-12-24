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

function pushed(cwd: string): boolean {
  const read = (ref: string) =>
    spawnSync("git", ["-C", cwd, "rev-parse", "--verify", ref], { encoding: "utf8" }).stdout;

  return read("refs/remotes/origin/task") === read("refs/heads/task");
}

test("pushes the PR's branch before its PR opens, and again when it has new commits", () => {
  const work = checkout();

  expect(createPullRequest(work).status).toBe(0);
  expect(pushed(work)).toBe(true);

  commit(work, "b");

  expect(createPullRequest(work).status).toBe(0);
  expect(pushed(work)).toBe(true);
});

test("never overwrites commits someone else pushed: it blocks and says what git said", () => {
  const work = checkout();
  commit(work, "b");
  createPullRequest(work);
  git(work, "reset", "-q", "--hard", "HEAD~1");
  commit(work, "rewritten");

  const result = createPullRequest(work);

  expect(result.status).toBe(2);
  expect(result.stderr).toContain("rejected");
});

test("never pushes the branch pull requests merge into", () => {
  const work = checkout();
  git(work, "branch", "main");

  expect(createPullRequest(work, { head: "main" }).status).toBe(2);
  expect(createPullRequest(work, { base: "task" }).status).toBe(2);
  expect(pushed(work)).toBe(false);
});

test("leaves a private PR's branch off origin", () => {
  const work = checkout();

  expect(createPullRequest(work, { private: true }).status).toBe(0);
  expect(pushed(work)).toBe(false);
});
