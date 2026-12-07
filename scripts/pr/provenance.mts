import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { MS_PER_SECOND } from "../../packages/utils/src/date.ts";
import { inlineRscPayload } from "../verify/requests.mts";
import { type Build } from "./media.mts";

const run = promisify(execFile);

/** A whole diff of the app and packages, binary files included, can run to many megabytes. */
const MAX_GIT_OUTPUT = 268_435_456;

export async function git(repository: string, args: string[]): Promise<string> {
  const { stdout } = await run("git", args, {
    cwd: repository,
    encoding: "utf8",
    maxBuffer: MAX_GIT_OUTPUT,
  });

  return stdout.trim();
}

/**
 * The files a picture of `app` can be drawn from: the app and the shared packages, without the
 * files `.gitattributes` marks `never-on-screen`, such as tests. `.gitattributes` counts itself,
 * since a change to it changes which files count.
 */
export function screenSources(app: string): string[] {
  return [`apps/${app}`, "packages", ".gitattributes", ":(top,exclude,attr:never-on-screen)"];
}

/** The `<meta>` a page a command writes names its build in: the `sourcesStamp` of the code that wrote it. */
export const BUILD_META = "zoonk-build";

/**
 * A hash of the content of every file a picture of `app` can be drawn from, committed or not. A
 * page a command writes carries it, so a picture binds to the code that wrote the page whether or
 * not that code is committed yet, and stops binding once a source changes.
 */
export async function sourcesStamp({
  app,
  repository,
}: {
  app: string;
  repository: string;
}): Promise<string> {
  const paths = screenSources(app);

  const [indexed, changed] = await Promise.all([
    git(repository, ["ls-files", "-s", "-z", "--", ...paths]),
    git(repository, ["ls-files", "-m", "-d", "-o", "--exclude-standard", "-z", "--", ...paths]),
  ]);

  const blobs = new Map(
    indexed
      .split("\0")
      .filter(Boolean)
      .map((line) => {
        const [meta = "", path = ""] = line.split("\t");
        return [path, meta.split(" ")[1] ?? ""];
      }),
  );

  const edited = [...new Set(changed.split("\0").filter(Boolean))];
  const present = edited.filter((path) => existsSync(join(repository, path)));

  for (const path of edited) {
    blobs.delete(path);
  }

  const hashes = present.length > 0 ? await git(repository, ["hash-object", "--", ...present]) : "";

  for (const [index, hash] of hashes.split("\n").filter(Boolean).entries()) {
    blobs.set(present[index] ?? "", hash);
  }

  return sha256Text(
    [...blobs]
      .toSorted(([left], [right]) => left.localeCompare(right))
      .map(([path, hash]) => `${hash} ${path}`)
      .join("\n"),
  );
}

export async function latestScreenChange({
  app,
  commit,
  repository,
}: {
  app: string;
  commit: string;
  repository: string;
}): Promise<Date> {
  const log = ["log", "-1", "--format=%ct", commit];

  const changed =
    (await git(repository, [...log, "--", ...screenSources(app)])) || (await git(repository, log));

  return new Date(Number(changed) * MS_PER_SECOND);
}

export async function sha256File(path: string): Promise<string> {
  return createHash("sha256")
    .update(await readFile(path))
    .digest("hex");
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export async function commitIncludes({
  ancestor,
  commit,
  repository,
}: {
  ancestor: string;
  commit: string;
  repository: string;
}): Promise<boolean> {
  return run("git", ["merge-base", "--is-ancestor", ancestor, commit], { cwd: repository }).then(
    () => true,
    () => false,
  );
}

export async function notInHistory({
  commit,
  repository,
}: {
  commit: string;
  repository: string;
}): Promise<string | undefined> {
  if (await commitIncludes({ ancestor: commit, commit: "HEAD", repository })) {
    return undefined;
  }

  const head = await git(repository, ["log", "-1", "--format=%h %s", "HEAD"]);
  return `${commit.slice(0, 10)} is not in this branch's history; HEAD is ${head}`;
}

export async function latestCommit({
  commit,
  paths,
  repository,
}: {
  commit: string;
  paths: string[];
  repository: string;
}): Promise<string> {
  return git(repository, ["log", "-1", "--format=%h %s", `${commit}..HEAD`, "--", ...paths]);
}

/**
 * The newest commit on HEAD after `commit` that touched `paths`, as "<short sha> <subject>"; a
 * commit HEAD doesn't contain (rebased away, another branch) counts as outdated by HEAD itself.
 */
export async function latestCommitSince({
  commit,
  paths,
  repository,
}: {
  commit: string;
  paths: string[];
  repository: string;
}): Promise<string | undefined> {
  const missing = await notInHistory({ commit, repository });

  if (missing) {
    return missing;
  }

  return (await latestCommit({ commit, paths, repository })) || undefined;
}

async function uncommittedChanges({
  paths,
  repository,
}: {
  paths: string[];
  repository: string;
}): Promise<string | undefined> {
  const [diff, untracked] = await Promise.all([
    git(repository, ["diff", "HEAD", "--binary", "--", ...paths]),
    git(repository, ["ls-files", "--others", "--exclude-standard", "--", ...paths]),
  ]);

  if (!diff && !untracked) {
    return undefined;
  }

  const files = untracked ? untracked.split("\n") : [];

  const contents = await Promise.all(
    files.map(async (file) => `${file}\n${await sha256File(join(repository, file))}`),
  );

  return sha256Text([diff, ...contents].join("\n"));
}

/** Like make: a build is current when no source file under `paths` changed after it. */
async function builtAfterSources({
  builtAt,
  paths,
  repository,
}: {
  builtAt: number;
  paths: string[];
  repository: string;
}): Promise<boolean> {
  const files = await git(repository, [
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    ...paths,
  ]);

  const times = await Promise.all(
    files
      .split("\n")
      .filter(Boolean)
      .map(async (file) =>
        stat(join(repository, file)).then(
          (stats) => stats.mtimeMs,
          () => 0,
        ),
      ),
  );

  return times.every((time) => time <= builtAt);
}

export type CheckoutBuild = Omit<Build, "id"> & { current?: string; stamp: string };

/**
 * `current` is the build id `next build` wrote to the app's `.next`, when that build is newer
 * than every source file of the app and the shared packages. `stamp` is the one a page a command
 * writes from this checkout carries.
 */
export async function readCheckoutBuild({
  app,
  repository,
}: {
  app: string;
  repository: string;
}): Promise<CheckoutBuild> {
  const paths = screenSources(app);
  const buildIdFile = join(repository, "apps", app, ".next", "BUILD_ID");

  const [commit, changes, stamp] = await Promise.all([
    git(repository, ["rev-parse", "HEAD"]),
    uncommittedChanges({ paths, repository }),
    sourcesStamp({ app, repository }),
  ]);

  if (!existsSync(buildIdFile)) {
    return { app, changes, commit, stamp };
  }

  const [id, { mtimeMs }] = await Promise.all([readFile(buildIdFile, "utf8"), stat(buildIdFile)]);
  const fresh = await builtAfterSources({ builtAt: mtimeMs, paths, repository });

  return { app, changes, commit, current: fresh ? id.trim() : undefined, stamp };
}

function buildField(row: string): unknown {
  try {
    const root: unknown = JSON.parse(row.slice("0:".length));
    return typeof root === "object" && root !== null ? Reflect.get(root, "b") : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Next.js writes the build id into the root row (`0:`) of the payload each page inlines, as `"b"`,
 * when no deployment id is set, as on a local `next start`; `next dev` writes "development".
 */
export function servedBuildId(html: string): string | undefined {
  const ids = new Set(
    inlineRscPayload(html)
      .split("\n")
      .filter((row) => row.startsWith("0:"))
      .map((row) => buildField(row)),
  );

  const [id] = ids;
  return ids.size === 1 && typeof id === "string" ? id : undefined;
}

/** `written` is the build a page a command wrote names in its `BUILD_META`. */
export function bindBuild({
  checkout,
  html,
  written,
}: {
  checkout: CheckoutBuild;
  html: string;
  written?: string | null;
}): Build {
  const { current, stamp, ...build } = checkout;
  const served = servedBuildId(html);

  if (current !== undefined && served === current) {
    return { ...build, id: current };
  }

  return { ...build, id: written === stamp ? stamp : "unknown" };
}

export async function resolveCommit({
  repository,
  revision,
}: {
  repository: string;
  revision: string;
}): Promise<string> {
  return git(repository, ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`]).catch(
    (error: unknown) => {
      throw new Error(`${revision} is not a commit in this repository.`, { cause: error });
    },
  );
}
