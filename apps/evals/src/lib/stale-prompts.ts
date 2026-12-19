import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { logWarning } from "@zoonk/utils/logger";
import { taskPromptFiles } from "./comparisons/generation-source";

const run = promisify(execFile);
const root = path.resolve(process.cwd(), "../..");

async function output(command: string, args: string[]): Promise<string> {
  const { stdout } = await run(command, args, { cwd: root });
  return stdout.trim();
}

function stderrOf(error: unknown): string {
  return error instanceof Error && "stderr" in error ? String(error.stderr) : "";
}

/**
 * The open pull request's base, else main. A lookup that fails for another reason stops the run,
 * since guessing main would skip a stacked branch's base.
 */
async function baseBranch(): Promise<string> {
  try {
    return (
      (await output("gh", ["pr", "view", "--json", "baseRefName", "-q", ".baseRefName"])) || "main"
    );
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      logWarning("GitHub CLI isn't installed, so prompts are checked against origin/main.");
      return "main";
    }

    if (stderrOf(error).includes("no pull requests found")) {
      return "main";
    }

    throw new Error(
      `Couldn't read this branch's pull request to check its prompts against the base: ${stderrOf(error).trim()}`,
      { cause: error },
    );
  }
}

/**
 * A prompt the base branch edited after this branch was cut makes every run on the old one
 * worthless once the branches merge, so paid generation waits for the merge. Commits that leave
 * the task's prompts alone never stop it: the base moves too often for that.
 */
export async function assertPromptsCurrent(taskIds: readonly string[]): Promise<void> {
  const base = await baseBranch();

  await output("git", ["fetch", "--quiet", "origin", base]).catch((error: unknown) => {
    throw new Error(
      `Couldn't fetch origin/${base} to check that this branch has its latest prompts.`,
      { cause: error },
    );
  });

  const stale = await Promise.all(
    taskIds.map(async (taskId) => {
      const files = await taskPromptFiles(taskId);

      if (files.length === 0) {
        return null;
      }

      const commits = await output("git", [
        "log",
        "--format=%h %s",
        `HEAD..origin/${base}`,
        "--",
        ...files,
      ]);

      if (!commits) {
        return null;
      }

      const changed = await output("git", [
        "diff",
        "--name-only",
        `HEAD...origin/${base}`,
        "--",
        ...files,
      ]);

      return `${taskId}: ${changed.split("\n").join(", ")}\n${commits}`;
    }),
  );

  const found = stale.filter((entry) => entry !== null);

  if (found.length > 0) {
    throw new Error(
      [
        `origin/${base} changed prompts these evals send after this branch left it, so runs on this checkout would measure the old prompts:`,
        ...found,
        `Merge origin/${base} into this branch first, then run again.`,
      ].join("\n"),
    );
  }
}
