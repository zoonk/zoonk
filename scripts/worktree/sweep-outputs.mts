// Imported by scripts/worktree/sweep.mts before node_modules exist, so nothing here may come from node_modules.
import { type Dirent, existsSync, lstatSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import path from "node:path";
import { MS_PER_HOUR } from "../../packages/utils/src/date.ts";

/**
 * Build output nobody touched for this long belongs to a task that moved on; one that resumes
 * rebuilds. Parallel agents write hundreds of gigabytes a day, so a longer wait fills the disk.
 */
export const IDLE_MS = 2 * MS_PER_HOUR;
export const AUTO_SWEEP_COOLDOWN_MS = MS_PER_HOUR;
const LOW_DISK_FREE_GB = 50;
const GIGABYTE = 1024 ** 3;
export const LOW_DISK_FREE_BYTES = LOW_DISK_FREE_GB * GIGABYTE;

// Deep enough for a scratch or review folder's copied checkout, such as task/build/lane/apple/DerivedData.
const MAX_DEPTH = 6;
/** Xcode logs a build two folders below its build folder, which is where `changedSince` looks. */
const CHANGE_DEPTH = 3;
const SKIPPED_DIRECTORIES = new Set([".git", "Logs", "src"]);

const GRADLE_SCRIPTS = [
  "build.gradle.kts",
  "settings.gradle.kts",
  "build.gradle",
  "settings.gradle",
];

// What Xcode remakes in its build folder. Its `Logs` keep test results, which no build brings back.
const XCODE_OUTPUTS = new Set([
  "Build",
  "CompilationCache.noindex",
  "Index.noindex",
  "ModuleCache.noindex",
  "SDKExplicitPrecompiledModules",
  "SDKStatCaches.noindex",
  "SourcePackages",
]);

/** Local workflow runs and test results sit inside build folders, and no build brings them back. */
const KEPT_IN_OUTPUTS = ["reports", "test-results", "workflow-data"];

function isXcodeBuildFolder(names: Set<string>): boolean {
  return names.has("info.plist") && [...XCODE_OUTPUTS].some((name) => names.has(name));
}

function isBuildOutput({
  inWorktree,
  name,
  siblings,
}: {
  inWorktree: boolean;
  name: string;
  siblings: Set<string>;
}): boolean {
  if (name === ".next" || name === ".next-e2e") {
    return true;
  }

  if (name === "build" || name === ".gradle" || name === ".kotlin") {
    return GRADLE_SCRIPTS.some((script) => siblings.has(script));
  }

  if (name === ".build") {
    return siblings.has("Package.swift");
  }

  return name === "node_modules" && !inWorktree;
}

export function readEntries(directory: string): Dirent[] {
  try {
    return readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }
}

/** Only what an earlier sweep put back is left in it. */
function isSwept(output: string): boolean {
  const entries = readEntries(output);
  return entries.length > 0 && entries.every(({ name }) => KEPT_IN_OUTPUTS.includes(name));
}

export function findBuildOutputs({
  inWorktree,
  root,
  skip = new Set(),
}: {
  inWorktree: boolean;
  root: string;
  skip?: Set<string>;
}): string[] {
  const found: string[] = [];

  function visit(directory: string, depth: number): void {
    if (skip.has(directory)) {
      return;
    }

    const entries = readEntries(directory);
    const names = new Set(entries.map(({ name }) => name));

    if (isXcodeBuildFolder(names)) {
      found.push(
        ...entries
          .filter((entry) => entry.isDirectory() && XCODE_OUTPUTS.has(entry.name))
          .map(({ name }) => path.join(directory, name)),
      );

      return;
    }

    const folders = entries.filter(
      (entry) => entry.isDirectory() && !SKIPPED_DIRECTORIES.has(entry.name),
    );

    const targets =
      inWorktree && depth === 0 && names.has("apps")
        ? folders.filter(({ name }) => name === "apps" || name === "scripts")
        : folders;

    for (const { name } of targets) {
      const child = path.join(directory, name);

      if (isBuildOutput({ inWorktree, name, siblings: names })) {
        if (!isSwept(child)) {
          found.push(child);
        }
      } else if (depth < MAX_DEPTH && !(inWorktree && name === "node_modules")) {
        visit(child, depth + 1);
      }
    }
  }

  visit(root, 0);
  return found;
}

/**
 * The app, or the tool in `scripts`, a worktree's build belongs to. Its servers, builds and tests
 * run inside that folder, while an agent's session sits at the worktree's root for as long as its thread is open.
 */
export function outputOwner({ output, worktree }: { output: string; worktree: string }): string {
  const [group = "", name = ""] = path.relative(worktree, output).split(path.sep);
  return path.join(worktree, group, name);
}

/** Moves a build out at once, so another one never finds it half gone, and puts back what no build remakes. */
export function moveBuildOutput({ output, to }: { output: string; to: string }): void {
  renameSync(output, to);

  for (const name of KEPT_IN_OUTPUTS.filter((kept) => existsSync(path.join(to, kept)))) {
    mkdirSync(output, { recursive: true });
    renameSync(path.join(to, name), path.join(output, name));
  }
}

/** Stops at the first recent change, so a build in use, which can hold thousands of files, reads fast. */
export function changedSince({
  depth = CHANGE_DEPTH,
  since,
  target,
}: {
  depth?: number;
  since: number;
  target: string;
}): boolean {
  const stats = lstatSync(target, { throwIfNoEntry: false });

  if (!stats || stats.mtimeMs > since) {
    return Boolean(stats);
  }

  return (
    stats.isDirectory() &&
    depth > 0 &&
    readEntries(target).some((entry) =>
      changedSince({ depth: depth - 1, since, target: path.join(target, entry.name) }),
    )
  );
}

export function shouldSkipAutomaticSweep({
  automatic,
  dryRun,
  freeDiskBytes,
  lastSweepAtMs,
  now,
}: {
  automatic: boolean;
  dryRun: boolean;
  freeDiskBytes: number;
  lastSweepAtMs: number | undefined;
  now: number;
}): boolean {
  if (!automatic || dryRun || lastSweepAtMs === undefined || freeDiskBytes < LOW_DISK_FREE_BYTES) {
    return false;
  }

  return now - lastSweepAtMs < AUTO_SWEEP_COOLDOWN_MS;
}
