// Imported by scripts/worktree/sweep.mts before node_modules exist, so nothing here may come from node_modules.
import { lstatSync } from "node:fs";
import path from "node:path";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { readEntries } from "./sweep-outputs.mts";

/** An empty file with this name, anywhere in a review folder, keeps all its evidence. */
const KEEP_FILE = ".keep";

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
  ".trace",
  ".wav",
  ".webm",
  ".webp",
  ".xcresult",
]);

type FolderContents = { evidence: string[]; files: string[]; isKept: boolean };

function isEvidence(name: string): boolean {
  return EVIDENCE_EXTENSIONS.has(path.extname(name).toLowerCase());
}

function readContents(directory: string): FolderContents {
  const entries = readEntries(directory);
  const paths = entries.map((entry) => ({ entry, target: path.join(directory, entry.name) }));

  const children = paths
    .filter(({ entry }) => entry.isDirectory() && entry.name !== ".git")
    .map(({ target }) => readContents(target));

  return {
    evidence: [
      ...paths
        .filter(({ entry }) => (entry.isDirectory() || entry.isFile()) && isEvidence(entry.name))
        .map(({ target }) => target),
      ...children.flatMap(({ evidence }) => evidence),
    ],
    files: [
      ...paths.filter(({ entry }) => !entry.isDirectory()).map(({ target }) => target),
      ...children.flatMap(({ files }) => files),
    ],
    isKept:
      entries.some(({ name }) => name === KEEP_FILE || name === ".git") ||
      children.some(({ isKept }) => isKept),
  };
}

/** A copied or unzipped file keeps its old modification time, and its change time says when it arrived. */
function isOlderThan({ file, since }: { file: string; since: number }): boolean {
  const stats = lstatSync(file, { throwIfNoEntry: false });
  return !stats || Math.max(stats.mtimeMs, stats.ctimeMs) <= since;
}

/**
 * Screenshots, recordings, installable builds and test results in review folders where no file
 * changed for a week. A folder that holds a git checkout is left alone, since its pictures can be source.
 */
export function findOldEvidence({
  now,
  root,
}: {
  now: number;
  root: string;
}): { evidence: string[]; folder: string }[] {
  const since = now - MS_PER_WEEK;

  return readEntries(root)
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => path.join(root, name))
    .map((folder) => ({ folder, ...readContents(folder) }))
    .filter(({ evidence, isKept }) => evidence.length > 0 && !isKept)
    .filter(({ files }) => files.every((file) => isOlderThan({ file, since })))
    .map(({ evidence, folder }) => ({
      evidence: evidence.filter(
        (target) => !evidence.some((other) => target.startsWith(`${other}${path.sep}`)),
      ),
      folder,
    }));
}
