import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * With commits left to push, T3 Code's tool stops to ask the user to approve the repository's push
 * hooks and waits up to an hour while they're away. Agents read "push this branch, then open its PR"
 * in its description and call it straight away, so the push it promises happens here.
 */
const PUSH_FAILED =
  "Pushing it failed, and the pull request tool would now wait for the user. Fix what git says, run `git push -u origin HEAD`, then call the tool again.";

type Request = { base: string; cwd: string; head?: string; private?: boolean };

function git(cwd: string, args: string[]): string | null {
  try {
    return execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/** Inside the minute Claude Code gives a hook, so a stuck push ends with a reason. */
const PUSH_TIMEOUT_MS = 45_000;

const ON_BASE =
  "This branch is the one pull requests merge into. Move your commits to a branch of their own (`git switch -c <branch>`), then call the tool again.";

/** An ordinary push of the PR's own branch, never forced. Returns what git said when it fails. */
function pushProblem(cwd: string, branch: string): string | null {
  const { status, stderr } = spawnSync(
    "git",
    ["-C", cwd, "push", "-u", "origin", `refs/heads/${branch}:refs/heads/${branch}`],
    {
      encoding: "utf8",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdio: ["ignore", "ignore", "pipe"],
      timeout: PUSH_TIMEOUT_MS,
    },
  );

  return status === 0 ? null : `${PUSH_FAILED}\n${stderr.trim()}`;
}

function blockedReason({ base, cwd, head, private: isPrivate }: Request): string | null {
  const branch = head ?? git(cwd, ["branch", "--show-current"]);

  if (
    isPrivate ||
    !branch ||
    git(cwd, ["rev-parse", "--verify", `refs/heads/${branch}`]) === null
  ) {
    return null;
  }

  if (branch === "main" || branch === base) {
    return ON_BASE;
  }

  const ahead = git(cwd, [
    "rev-list",
    "--count",
    `refs/remotes/origin/${branch}..refs/heads/${branch}`,
  ]);

  return ahead === "0" ? null : pushProblem(cwd, branch);
}

function readRequest(): Request {
  const input: unknown = JSON.parse(readFileSync(0, "utf8"));
  const { cwd, tool_input: toolInput } = (input ?? {}) as { cwd?: unknown; tool_input?: unknown };
  const given = (toolInput ?? {}) as { base?: unknown; head?: unknown; private?: unknown };
  const { base, head } = given;

  return {
    base: typeof base === "string" && base !== "" ? base : "main",
    cwd: typeof cwd === "string" ? cwd : process.cwd(),
    head: typeof head === "string" && head !== "" ? head : undefined,
    private: given.private === true,
  };
}

if (import.meta.main) {
  const reason = blockedReason(readRequest());

  if (reason !== null) {
    process.stderr.write(`Blocked: the branch isn't pushed. ${reason}\n`);
    process.exitCode = 2;
  }
}
