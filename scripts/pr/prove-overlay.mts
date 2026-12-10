import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { git } from "./provenance.mts";

/** Folders whose files only tests read: a fixture or helper a PR adds there travels with its test. */
const SUPPORT = [
  /^apps\/[^/]+\/e2e\//u,
  /^packages\/e2e\//u,
  /^packages\/testing\//u,
  /(?:^|\/)_test-utils\//u,
  /(?:^|\/)_browser-tests\//u,
];

/** Runner setup and what a build runs stays the base's own: it decides how the base runs, not what the test checks. */
const RUNNER = [
  /(?:^|\/)[^/]*\.config\.[cm]?[jt]sx?$/u,
  /(?:^|\/)global-setup\.[cm]?[jt]s$/u,
  /(?:^|\/)setup-tests?\.[cm]?[jt]sx?$/u,
  /(?:^|\/)prepare-data\.[cm]?[jt]s$/u,
  /(?:^|\/)package\.json$/u,
];

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/u;

export function isTestSupport(path: string): boolean {
  return (
    !RUNNER.some((pattern) => pattern.test(path)) &&
    (TEST_FILE.test(path) || SUPPORT.some((pattern) => pattern.test(path)))
  );
}

export type Overlay = { copy: string[]; remove: string[] };

/**
 * From `git diff --name-status --no-renames <base>` and the untracked files: the test-support files
 * this branch added or changed, which the base gets, and the ones it deleted, which the base loses.
 */
export function overlayOf({
  nameStatus,
  target,
  untracked,
}: {
  nameStatus: string;
  target: string;
  untracked: string[];
}): Overlay {
  const rows = nameStatus
    .split("\n")
    .filter(Boolean)
    .map((row) => {
      const [status = "", path = ""] = row.split("\t");
      return { deleted: status.startsWith("D"), path };
    });

  const copy = new Set([
    target,
    ...[...rows.filter((row) => !row.deleted).map((row) => row.path), ...untracked].filter((path) =>
      isTestSupport(path),
    ),
  ]);

  const remove = rows
    .filter((row) => row.deleted && isTestSupport(row.path) && row.path !== target)
    .map((row) => row.path);

  return { copy: [...copy].toSorted(), remove: remove.toSorted() };
}

export async function readOverlay({
  base,
  repository,
  target,
}: {
  base: string;
  repository: string;
  target: string;
}): Promise<Overlay> {
  const [nameStatus, untracked] = await Promise.all([
    git(repository, ["diff", "--name-status", "--no-renames", base]),
    git(repository, ["ls-files", "--others", "--exclude-standard"]),
  ]);

  return overlayOf({ nameStatus, target, untracked: untracked.split("\n").filter(Boolean) });
}

export type AppliedFile = { path: string; sha256: string | null };

/** Copies the overlay from `from` into `to`, the base checkout, and returns what it wrote. */
export async function applyOverlay({
  from,
  overlay,
  to,
}: {
  from: string;
  overlay: Overlay;
  to: string;
}): Promise<AppliedFile[]> {
  const copied = await Promise.all(
    overlay.copy.map(async (path) => {
      const source = join(from, path);

      if (!existsSync(source)) {
        return { path, sha256: null };
      }

      await mkdir(dirname(join(to, path)), { recursive: true });
      await copyFile(source, join(to, path));
      const bytes = await readFile(source);

      return { path, sha256: createHash("sha256").update(bytes).digest("hex") };
    }),
  );

  await Promise.all(overlay.remove.map(async (path) => rm(join(to, path), { force: true })));

  return [...copied, ...overlay.remove.map((path) => ({ path, sha256: null }))];
}
