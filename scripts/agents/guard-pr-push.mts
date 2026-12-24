import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PUSH_FIRST =
  "Run `git push -u origin HEAD` first, then call the pull request tool again: with commits left to push, it stops to ask the user to approve the repository's push hooks and waits up to an hour while they're away.";

type Request = { cwd: string; head?: string; private?: boolean };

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

function blockedReason({ cwd, head, private: isPrivate }: Request): string | null {
  const branch = head ?? git(cwd, ["branch", "--show-current"]);

  if (
    isPrivate ||
    !branch ||
    git(cwd, ["rev-parse", "--verify", `refs/heads/${branch}`]) === null
  ) {
    return null;
  }

  const ahead = git(cwd, [
    "rev-list",
    "--count",
    `refs/remotes/origin/${branch}..refs/heads/${branch}`,
  ]);

  return ahead === "0" ? null : PUSH_FIRST;
}

function readRequest(): Request {
  const input: unknown = JSON.parse(readFileSync(0, "utf8"));
  const { cwd, tool_input: toolInput } = (input ?? {}) as { cwd?: unknown; tool_input?: unknown };
  const { head, private: isPrivate } = (toolInput ?? {}) as { head?: unknown; private?: unknown };

  return {
    cwd: typeof cwd === "string" ? cwd : process.cwd(),
    head: typeof head === "string" && head !== "" ? head : undefined,
    private: isPrivate === true,
  };
}

if (import.meta.main) {
  const reason = blockedReason(readRequest());

  if (reason !== null) {
    process.stderr.write(`Blocked: the branch isn't pushed. ${reason}\n`);
    process.exitCode = 2;
  }
}
