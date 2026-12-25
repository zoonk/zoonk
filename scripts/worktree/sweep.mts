// Worktree setup starts this file with `node` before a new worktree has dependencies, so nothing it
// imports may come from node_modules.

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  closeSync,
  lstatSync,
  mkdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statfsSync,
} from "node:fs";
import { homedir, userInfo } from "node:os";
import path from "node:path";
import { shutDownIdleEmulators } from "../../apps/android/scripts/emulators.mts";
import {
  API_CLIENT_READY_FILE,
  apiClientToolDirectory,
} from "../../apps/apple/scripts/api-client-tool.mts";
import { apiClientCacheDirectory } from "../../apps/apple/scripts/api-client.mts";
import { READY_FILE, swiftPackagesDirectory } from "../../apps/apple/scripts/swift-packages.mts";
import {
  reclaimOrphanedTestSimulators,
  trimSimulators,
} from "../../apps/apple/scripts/trim-simulators.mts";
import {
  CAS_LAST_USED_FILE,
  xcodeCasDirectory,
} from "../../apps/apple/scripts/xcodebuild-args.mts";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { tryExclusiveLock } from "../dev/exclusive-lock.mts";
import { isInside, listProcessDirectories, listRegisteredWorktrees } from "./cleanup.mts";
import { removeOrphanedProveBases } from "./prove-bases.mts";
import { findOldEvidence } from "./review-evidence.mts";
import {
  IDLE_MS,
  changedSince,
  findBuildOutputs,
  moveBuildOutput,
  outputOwner,
  readEntries,
  shouldSkipAutomaticSweep,
} from "./sweep-outputs.mts";

const UNUSED_SWIFT_PACKAGES_MS = MS_PER_WEEK;

const repository = realpathSync(path.resolve(import.meta.dirname, "../.."));
const cacheDirectory = path.join(homedir(), ".cache", "zoonk");
const trashDirectory = path.join(cacheDirectory, "trash");
const logPath = path.join(cacheDirectory, "sweep.log");

// Leads keep their notes, reports and evidence here, and copied builds pile up beside them.
const reviewDirectory = path.join(homedir(), "zoonk-review");

const SHARED_CACHES = [
  { baseDirectory: swiftPackagesDirectory, readyFile: READY_FILE },
  { baseDirectory: xcodeCasDirectory, readyFile: CAS_LAST_USED_FILE },
  { baseDirectory: apiClientCacheDirectory, readyFile: API_CLIENT_READY_FILE },
  { baseDirectory: apiClientToolDirectory, readyFile: API_CLIENT_READY_FILE },
];

function realPath(target: string): string {
  try {
    return realpathSync(target);
  } catch {
    return target;
  }
}

function listScratchRoots(): string[] {
  const temporary = realPath("/tmp");
  const { uid } = userInfo();

  const owned = readEntries(temporary)
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => path.join(temporary, name))
    .filter((directory) => lstatSync(directory, { throwIfNoEntry: false })?.uid === uid);

  return [reviewDirectory, ...owned];
}

function freeBytes(): number {
  const { bavail, bsize } = statfsSync(homedir());
  return bavail * bsize;
}

/** The log's date is the last sweep's, so a dry run never writes to it. */
function reporter({ dryRun }: { dryRun: boolean }): (line: string) => void {
  return (line) => {
    const stamped = `${new Date().toISOString()} ${line}\n`;
    process.stdout.write(stamped);

    if (!dryRun) {
      appendFileSync(logPath, stamped);
    }
  };
}

/** The sweep empties the trash once everything is moved. */
function moveToTrash(target: string, report: (line: string) => void): void {
  try {
    moveBuildOutput({ output: target, to: path.join(trashDirectory, randomUUID()) });
    report(`Removed ${target}`);
  } catch (error) {
    report(`Kept ${target}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** One log line per folder, since a folder can hold thousands of screenshots. */
function removeOldEvidence({
  dryRun,
  folder,
  now,
  report,
}: {
  dryRun: boolean;
  folder: string;
  now: number;
  report: (line: string) => void;
}): void {
  try {
    const evidence = findOldEvidence({ folder, now });

    if (!dryRun) {
      for (const target of evidence) {
        renameSync(target, path.join(trashDirectory, randomUUID()));
      }
    }

    if (evidence.length > 0) {
      const verb = dryRun ? "Would remove" : "Removed";
      report(`${verb} ${evidence.length} old screenshots, recordings and results from ${folder}`);
    }
  } catch (error) {
    report(`Kept what's left in ${folder}: ${String(error)}`);
  }
}

function sweepReviewFolders({
  isBusy,
  ...options
}: {
  dryRun: boolean;
  isBusy: (directory: string) => boolean;
  now: number;
  report: (line: string) => void;
}): void {
  const folders = readEntries(reviewDirectory)
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => path.join(reviewDirectory, name))
    .filter((directory) => !isBusy(directory));

  for (const folder of folders) {
    removeOldEvidence({ ...options, folder });
  }
}

function removeUnusedCacheEntries({
  baseDirectory,
  now,
  readyFile,
  remove,
}: {
  baseDirectory: string;
  now: number;
  readyFile: string;
  remove: (target: string) => void;
}): void {
  const isUnused = (directory: string) =>
    !changedSince({
      since: now - UNUSED_SWIFT_PACKAGES_MS,
      target: path.join(directory, readyFile),
    });

  const unused = readEntries(baseDirectory)
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => path.join(baseDirectory, name))
    .filter((directory) => isUnused(directory));

  for (const directory of unused) {
    // A build holds the lock while populating or refreshing the ready stamp.
    const lock = tryExclusiveLock(`${directory}.lock`);

    if (lock !== undefined) {
      try {
        if (isUnused(directory)) {
          remove(directory);
        }
      } finally {
        closeSync(lock);
      }
    }
  }
}

/**
 * Deletes build output that tasks left behind and every build remakes: in worktrees, scratch and review
 * folders once nothing touched it for `IDLE_MS`, Swift packages no build used for a week, and
 * simulators' wallpaper snapshots. Also deletes the week-old screenshots and recordings of review
 * folders. Never where a process is running. Also shuts down emulators nobody has used for hours.
 */
export async function sweep({ dryRun = false }: { dryRun?: boolean } = {}): Promise<void> {
  const report = reporter({ dryRun });

  const remove = (target: string) =>
    dryRun ? report(`Would remove ${target}`) : moveToTrash(target, report);

  const now = Date.now();
  const freeBefore = freeBytes();
  const registered = await listRegisteredWorktrees(repository);
  const worktrees = registered.map((worktree) => realPath(worktree));
  const isIdle = (output: string) => !changedSince({ since: now - IDLE_MS, target: output });

  // The first worktree is the main checkout, which holds someone's own work.
  const idleWorktreeOutputs = worktrees
    .slice(1)
    .filter((worktree) => worktree !== repository)
    .flatMap((worktree) =>
      findBuildOutputs({ inWorktree: true, root: worktree })
        .filter((output) => isIdle(output))
        .map((output) => ({ output, owner: outputOwner({ output, worktree }) })),
    );

  const idleScratchOutputs = listScratchRoots().flatMap((root) =>
    findBuildOutputs({ inWorktree: false, root, skip: new Set(worktrees) })
      .filter((output) => isIdle(output))
      .map((output) => ({ output, owner: path.dirname(output) })),
  );

  // Listed after the slow scan, so a task that started meanwhile keeps its builds.
  const processes = await listProcessDirectories();

  const isBusy = (directory: string) =>
    processes.some((item) => isInside({ directories: [directory], path: item.directory }));

  if (!dryRun) {
    rmSync(trashDirectory, { force: true, recursive: true });
    mkdirSync(trashDirectory, { recursive: true });
  }

  for (const { output, owner } of [...idleWorktreeOutputs, ...idleScratchOutputs]) {
    if (!isBusy(owner) && isIdle(output)) {
      remove(output);
    }
  }

  sweepReviewFolders({ dryRun, isBusy, now, report });
  await removeOrphanedProveBases({ dryRun, isBusy, report, repository });

  for (const cache of SHARED_CACHES) {
    removeUnusedCacheEntries({ ...cache, now, remove });
  }

  if (process.platform === "darwin") {
    reclaimOrphanedTestSimulators({ dryRun, report });
    trimSimulators(remove, { dryRun });
  }

  shutDownIdleEmulators({ dryRun, report });

  if (!dryRun) {
    rmSync(trashDirectory, { force: true, recursive: true });
  }

  const freed = (freeBytes() - freeBefore) / 1024 ** 3;
  report(`Sweep finished; free space changed by ${freed.toFixed(1)} GB.`);
}

/** Runs the sweep apart from the caller, which doesn't wait for it; one sweep runs at a time. */
export function startSweep(): void {
  spawn(process.execPath, [import.meta.filename, "--auto"], {
    detached: true,
    stdio: "ignore",
  }).unref();
}

if (import.meta.main) {
  mkdirSync(cacheDirectory, { recursive: true });

  if (tryExclusiveLock(`${logPath}.lock`) === undefined) {
    process.stdout.write("Another sweep is running.\n");
  } else {
    const automatic = process.argv.includes("--auto");
    const dryRun = process.argv.includes("--dry-run");
    const lastSweepAtMs = lstatSync(logPath, { throwIfNoEntry: false })?.mtimeMs;

    if (
      !shouldSkipAutomaticSweep({
        automatic,
        dryRun,
        freeDiskBytes: freeBytes(),
        lastSweepAtMs,
        now: Date.now(),
      })
    ) {
      await sweep({ dryRun });
    }
  }
}
