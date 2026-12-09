import { execFile } from "node:child_process";
import { open } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = path.resolve(process.cwd(), "../..");
const MAX_OUTPUT = 64 * 1024 * 1024;
const POINTER_HEADER = "version https://git-lfs.github.com/spec/v1";

export function taskResults(taskId: string) {
  return `*/${taskId}`;
}

/**
 * Read from the file itself: `git lfs ls-files` marks a pulled file that a run has since rewritten
 * the same way as a pointer.
 */
async function isPointer(file: string): Promise<boolean> {
  const handle = await open(file).catch(() => null);

  if (!handle) {
    return false;
  }

  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(POINTER_HEADER.length), 0);
    return buffer.subarray(0, bytesRead).toString() === POINTER_HEADER;
  } finally {
    await handle.close();
  }
}

function lfs(args: string[]) {
  return run("git", ["lfs", ...args], { cwd: root, maxBuffer: MAX_OUTPUT });
}

/**
 * Saved results are Git LFS files that clones and worktrees leave as pointers (`.lfsconfig`), so
 * a command pulls what it reads first. Throws when any of them is still a pointer, before anything
 * is spent.
 */
export async function pullSavedResults(...folders: string[]) {
  const include = folders.map((folder) => `apps/evals/eval-results/${folder}`).join(",");
  const paths = ["--include", include, "--exclude", ""];

  try {
    await lfs(["pull", ...paths]);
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

  const { stdout } = await lfs(["ls-files", "--name-only", ...paths]);
  const files = stdout.split("\n").filter(Boolean);
  const checks = await Promise.all(files.map((file) => isPointer(path.join(root, file))));
  const pointers = files.filter((_, index) => checks[index]);

  if (pointers.length > 0) {
    throw new Error(
      `${pointers.length} saved eval results are still Git LFS pointers. Run git lfs install in the repository, then run this again.`,
    );
  }
}
