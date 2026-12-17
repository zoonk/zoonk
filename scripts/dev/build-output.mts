import { lstatSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

/** Next.js keeps its caches and lock too; the rest belongs to a dev server in the same checkout. */
const KEPT = new Set(["cache", "dev", "lock", "workflow-data"]);

/**
 * Turbo restores a cached build over the files already there, and a server writes the pages it
 * renders into the build it serves, so without this a restored build serves another build's pages.
 */
export function clearBuildOutput(output: string): void {
  const info = lstatSync(output, { throwIfNoEntry: false });

  if (!info) {
    return;
  }

  if (!info.isDirectory()) {
    throw new Error(`Expected a build directory at ${output}.`);
  }

  for (const name of readdirSync(output)) {
    if (!KEPT.has(name)) {
      rmSync(join(output, name), { force: true, recursive: true });
    }
  }
}

if (import.meta.main) {
  const output = process.argv[2];

  if (output !== ".next" && output !== ".next-e2e") {
    throw new Error("Usage: node build-output.mts <.next|.next-e2e>, from an app's directory");
  }

  clearBuildOutput(output);
}
