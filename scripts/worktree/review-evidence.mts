// Imported by scripts/worktree/sweep.mts before node_modules exist, so nothing here may come from node_modules.
import { type Dirent, lstatSync, readdirSync } from "node:fs";
import path from "node:path";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";

/** An empty file with this name, anywhere in a review folder, keeps all its evidence. */
const KEEP_FILE = ".keep";

/** Folders the tools show as one file. */
const BUNDLE_EXTENSIONS = new Set([".trace", ".xcresult"]);
const TEST_RESULTS_DIRECTORY = "test-results";
const TEST_RESULT_EXTENSIONS = new Set([".bin", ".pb", ".xml"]);

const EVIDENCE_EXTENSIONS = new Set([
  ".aab",
  ".apk",
  ".gif",
  ".heic",
  ".ipa",
  ".jpeg",
  ".jpg",
  ".m4a",
  ".mov",
  ".mp3",
  ".mp4",
  ".png",
  ".wav",
  ".webm",
  ".webp",
]);

function isBundle(entry: Dirent): boolean {
  return entry.isDirectory() && BUNDLE_EXTENSIONS.has(path.extname(entry.name).toLowerCase());
}

function isEvidenceFile({ directory, entry }: { directory: string; entry: Dirent }): boolean {
  const extension = path.extname(entry.name).toLowerCase();

  return (
    entry.isFile() &&
    (EVIDENCE_EXTENSIONS.has(extension) ||
      (TEST_RESULT_EXTENSIONS.has(extension) &&
        directory.split(path.sep).includes(TEST_RESULTS_DIRECTORY)))
  );
}

/** Nothing when the folder is protected: by a `.keep` file, or by a git checkout, whose pictures can be source. */
function listEvidence(directory: string): string[] | undefined {
  const entries = readdirSync(directory, { withFileTypes: true });

  if (entries.some(({ name }) => name === KEEP_FILE || name === ".git")) {
    return undefined;
  }

  const own = entries
    .filter((entry) => isBundle(entry) || isEvidenceFile({ directory, entry }))
    .map(({ name }) => path.join(directory, name));

  const nested = entries
    .filter((entry) => entry.isDirectory() && !isBundle(entry))
    .map(({ name }) => listEvidence(path.join(directory, name)));

  return nested.includes(undefined)
    ? undefined
    : [...own, ...nested.flatMap((found) => found ?? [])];
}

/** A copied or unzipped file keeps its old modification time, and its change time says when it arrived. */
function isOldEvidence({ now, target }: { now: number; target: string }): boolean {
  const stats = lstatSync(target);

  return (
    Math.max(stats.mtimeMs, stats.ctimeMs) <= now - MS_PER_WEEK &&
    (!stats.isDirectory() ||
      readdirSync(target).every((name) => isOldEvidence({ now, target: path.join(target, name) })))
  );
}

/**
 * Screenshots, recordings, app builds and test results in a review folder that are a week old. Throws
 * when part of the folder can't be read, since a `.keep` file may be in that part.
 */
export function findOldEvidence({ folder, now }: { folder: string; now: number }): string[] {
  return (listEvidence(folder) ?? []).filter((target) => isOldEvidence({ now, target }));
}
