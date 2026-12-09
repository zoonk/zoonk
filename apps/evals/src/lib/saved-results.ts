import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = path.resolve(process.cwd(), "../..");

export function taskResults(taskId: string) {
  return `*/${taskId}`;
}

/**
 * Saved results are Git LFS files that clones and worktrees leave as pointers (`.lfsconfig`), so
 * a command pulls what it reads first. Throws when they can't be pulled, before anything is spent.
 */
export async function pullSavedResults(...folders: string[]) {
  const include = folders.map((folder) => `apps/evals/eval-results/${folder}`).join(",");

  try {
    await run("git", ["lfs", "pull", "--include", include, "--exclude", ""], { cwd: root });
  } catch (error) {
    const stderr = error instanceof Error && "stderr" in error ? String(error.stderr) : "";

    if (stderr.includes("'lfs' is not a git command")) {
      throw new Error(
        "Saved eval results are Git LFS files. Install Git LFS (brew install git-lfs, then git lfs install) and run this again.",
        { cause: error },
      );
    }

    throw new Error(`Couldn't pull the saved eval results: ${stderr.trim()}`, { cause: error });
  }
}
