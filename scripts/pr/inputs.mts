import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { z } from "zod";
import { type CaptureItem, buildOf } from "./media.mts";
import {
  git,
  latestCommit,
  latestCommitSince,
  notInHistory,
  screenSources,
} from "./provenance.mts";

/**
 * An Android render is drawn by a screenshot test from the app's own fixtures, so the shared
 * packages count only where its Gradle build reads a file from them.
 */
async function androidRenderSources(repository: string): Promise<string[]> {
  const named = await git(repository, [
    "grep",
    "-h",
    "-o",
    "-E",
    String.raw`rootProject\.file\("\.\./\.\./[^"]+"\)`,
    "--",
    "apps/android/*.kts",
  ]).catch(() => "");

  const files = [...named.matchAll(/"\.\.\/\.\.\/(?<path>[^"]+)"/gu)].flatMap(
    (match) => match.groups?.path ?? [],
  );

  return ["apps/android", ".gitattributes", ...new Set(files)];
}

/**
 * The files a web build compiled: every source its server chunks' source maps name, as paths in
 * the repository. Client components render on the server too, so they're there, and `next build`
 * writes `.next/server` afresh, so nothing an earlier build compiled is. Files the server reads
 * at run time, such as fonts and images, aren't modules, and any change to one counts anyway.
 */
export type BuildInputs = { app: string; build: string; files: string[] };

export const INPUTS = "inputs.json";

const PROJECT_PATH = /\[project\]\/(?<path>[^\s"\]]+)/gu;
const TURBOPACK_PATH = /turbopack:\/\/\/(?<path>[^\s"[][^\s"]*)/gu;

function decoded(source: string): string {
  try {
    return decodeURIComponent(source);
  } catch {
    return source;
  }
}

function namedPaths({ from, source }: { from: string; source: string }): string[] {
  const text = decoded(source);

  const named = [...text.matchAll(PROJECT_PATH), ...text.matchAll(TURBOPACK_PATH)].flatMap(
    (match) => match.groups?.path ?? [],
  );

  const [first = ""] = text.split(" ");
  return first.startsWith(".") ? [...named, resolve(from, first)] : named;
}

function mapSources(map: unknown): string[] {
  if (typeof map !== "object" || map === null) {
    return [];
  }

  const sections: unknown = Reflect.get(map, "sections");
  const sources: unknown = Reflect.get(map, "sources");

  if (Array.isArray(sections)) {
    return sections.flatMap((section: unknown) =>
      typeof section === "object" && section !== null
        ? mapSources(Reflect.get(section, "map"))
        : [],
    );
  }

  return Array.isArray(sources)
    ? sources.filter((entry): entry is string => typeof entry === "string")
    : [];
}

/** Absolute and repository paths alike, as a source map in `.next/server` names them. */
async function mapPaths(file: string): Promise<string[]> {
  const parsed: unknown = JSON.parse(await readFile(file, "utf8"));
  return mapSources(parsed).flatMap((source) => namedPaths({ from: dirname(file), source }));
}

export async function readBuildInputs({
  app,
  build,
  repository,
}: {
  app: string;
  build: string;
  repository: string;
}): Promise<BuildInputs | undefined> {
  const server = join(repository, "apps", app, ".next", "server");

  if (!existsSync(server)) {
    return undefined;
  }

  const [entries, listed] = await Promise.all([
    readdir(server, { recursive: true }),
    git(repository, ["ls-files", "-z", "--", `apps/${app}`, "packages"]),
  ]);

  const tracked = new Set(listed.split("\0").filter(Boolean));
  const maps = entries.filter((entry) => entry.endsWith(".map"));
  const found = new Set<string>();

  for (const map of maps) {
    // oxlint-disable-next-line no-await-in-loop -- One at a time: together they run to hundreds of megabytes.
    for (const path of await mapPaths(join(server, map))) {
      const inside = relative(repository, resolve(repository, path)).replaceAll("\\", "/");

      if (tracked.has(inside)) {
        found.add(inside);
      }
    }
  }

  return found.size > 0 ? { app, build, files: [...found].toSorted() } : undefined;
}

type Change = { file: string; status: string };

async function changedFiles({
  commit,
  paths,
  repository,
}: {
  commit: string;
  paths: string[];
  repository: string;
}): Promise<Change[]> {
  const output = await git(repository, [
    "diff",
    "--name-status",
    "--no-renames",
    "-z",
    commit,
    "HEAD",
    "--",
    ...paths,
  ]);

  const fields = output.split("\0").filter(Boolean);

  return fields.flatMap((field, index) =>
    index % 2 === 0 ? [{ file: fields[index + 1] ?? "", status: field }] : [],
  );
}

async function fileAt({
  file,
  repository,
  revision,
}: {
  file: string;
  repository: string;
  revision: string;
}): Promise<string | undefined> {
  try {
    return await git(repository, ["show", `${revision}:${file}`]);
  } catch {
    return undefined;
  }
}

/** A catalog's entries by message, each with the source files that use it. */
function catalogEntries(text: string): Map<string, { body: string; uses: string[] }> {
  const blocks = text.split(/\n\s*\n/u).filter((block) => block.trim());

  return new Map(
    blocks.map((block) => {
      const lines = block.split("\n");

      const uses = lines.flatMap((line) =>
        line.startsWith("#:") ? line.slice(2).trim().split(/\s+/u) : [],
      );

      const body = lines.filter((line) => !line.startsWith("#")).join("\n");
      const key = body.split("\nmsgstr")[0] ?? body;
      return [key, { body, uses: uses.map((use) => use.replace(/:\d+$/u, "")) }];
    }),
  );
}

/**
 * The source files that use a message whose text changed between two versions of a catalog, as
 * paths in the repository; `undefined` when a change names no source, as the header's does.
 */
function catalogUses({
  after,
  before,
  catalog,
}: {
  after: string;
  before: string;
  catalog: string;
}): string[] | undefined {
  const [earlier, later] = [catalogEntries(before), catalogEntries(after)];
  const root = dirname(dirname(catalog));
  const uses: string[] = [];

  for (const key of new Set([...earlier.keys(), ...later.keys()])) {
    const [was, is] = [earlier.get(key), later.get(key)];

    if (was?.body !== is?.body) {
      const named = [...(was?.uses ?? []), ...(is?.uses ?? [])];

      if (named.length === 0) {
        return undefined;
      }

      uses.push(...named.map((use) => `${root}/${use}`));
    }
  }

  return uses;
}

const DOCUMENT = /\.mdx?$/u;
const MODULE = /\.(?:[cm]?[jt]sx?|json)$/u;
const IN_SOURCE = /^(?:apps|packages)\/[^/]+\/src\//u;

/** Files Next.js loads by their names alone, which no other file imports. */
const NAMED_BY_NEXT =
  /^apps\/[^/]+\/src\/(?:(?:instrumentation-client|instrumentation|proxy|middleware)\.[jt]s|mdx-components\.[jt]sx?)$/u;

const ROUTE_FILE =
  /^apps\/[^/]+\/src\/app\/(?:.+\/)?(?:page|layout|template|loading|error|not-found|default|forbidden|unauthorized|global-error|global-not-found|route|opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.(?:[jt]sx?|mdx)$/u;

function withoutScripts(text: string | undefined): string | undefined {
  try {
    const { scripts: _scripts, ...rest } = z.looseObject({}).parse(JSON.parse(text ?? ""));
    return JSON.stringify(rest);
  } catch {
    return undefined;
  }
}

async function changeShows({
  change: { file, status },
  commit,
  inputs,
  locale,
  repository,
}: {
  change: Change;
  commit: string;
  inputs: ReadonlySet<string>;
  locale: string;
  repository: string;
}): Promise<boolean> {
  const versions = async () =>
    Promise.all([commit, "HEAD"].map(async (revision) => fileAt({ file, repository, revision })));

  if (file.endsWith(".po")) {
    if (locale !== "unknown" && basename(file, ".po") !== locale.split("-")[0]) {
      return false;
    }

    const [before, after] = await versions();

    const uses =
      before === undefined || after === undefined
        ? undefined
        : catalogUses({ after, before, catalog: file });

    return uses === undefined || uses.some((use) => inputs.has(use));
  }

  if (basename(file) === "package.json") {
    const [before, after] = await versions();
    const [was, is] = [withoutScripts(before), withoutScripts(after)];
    return was === undefined || was !== is;
  }

  if (inputs.has(file)) {
    return true;
  }

  if (NAMED_BY_NEXT.test(file) || (status === "A" && ROUTE_FILE.test(file))) {
    return true;
  }

  if (DOCUMENT.test(file)) {
    return false;
  }

  if (MODULE.test(file) && IN_SOURCE.test(file)) {
    return false;
  }

  return true;
}

/**
 * The first change since `commit` that can show on a picture of the build `inputs` lists, as
 * "<file> (<short sha> <subject>)", compared by content, so a change undone since doesn't count.
 * A source file counts only if the build compiled it or Next.js loads it by its name (a new page
 * or layout, the client instrumentation); a document only if the build compiled it; a catalog
 * only in the picture's language, for a message a compiled file uses; a `package.json` unless
 * only its scripts changed. Anything else counts: styles, images, fonts, the schema, the
 * lockfile, configuration outside `src/` and `.gitattributes`.
 */
async function inputChangeSince({
  commit,
  inputs,
  locale,
  repository,
}: {
  commit: string;
  inputs: BuildInputs;
  locale: string;
  repository: string;
}): Promise<string | undefined> {
  const missing = await notInHistory({ commit, repository });

  if (missing) {
    return missing;
  }

  const paths = [...screenSources(inputs.app), "pnpm-lock.yaml"];
  const changes = await changedFiles({ commit, paths, repository });
  const files = new Set(inputs.files);

  const shown = await Promise.all(
    changes.map(async (change) =>
      changeShows({ change, commit, inputs: files, locale, repository }),
    ),
  );

  const first = changes.find((_change, index) => shown[index]);

  if (!first) {
    return undefined;
  }

  const latest = await latestCommit({ commit, paths: [first.file], repository });
  return `${first.file} (${latest})`;
}

export async function readInputs(folder: string): Promise<BuildInputs | undefined> {
  const path = join(folder, INPUTS);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capture's own file.
  return existsSync(path) ? (JSON.parse(await readFile(path, "utf8")) as BuildInputs) : undefined;
}

/**
 * What outdates each picture since its build, remembered per build. A web picture whose build
 * listed what it compiled (`inputs`) is outdated only by a change to that; any other by a commit
 * to what its platform builds from: an Android render's own app and the fixtures it reads, or the
 * app and the shared packages.
 */
export function outdatedSince(
  repository: string,
): (item: CaptureItem, inputs?: BuildInputs) => Promise<string | undefined> {
  const known = new Map<string, Promise<string | undefined>>();
  const android = androidRenderSources(repository);

  const remembered = async (key: string, work: () => Promise<string | undefined>) => {
    const started = known.get(key) ?? work();
    known.set(key, started);
    return started;
  };

  return async (item, inputs) => {
    const { app, commit, id } = buildOf(item);
    const { locale } = item;

    if (inputs && inputs.app === app && inputs.build === id) {
      return remembered(`${commit} ${id} ${locale}`, async () =>
        inputChangeSince({ commit, inputs, locale, repository }),
      );
    }

    if (item.platform === "android" && !item.device) {
      return remembered(`${commit} android`, async () =>
        latestCommitSince({ commit, paths: await android, repository }),
      );
    }

    return remembered(`${commit} ${app}`, async () =>
      latestCommitSince({ commit, paths: screenSources(app), repository }),
    );
  };
}
