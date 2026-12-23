import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const OUTPUT_LIMIT_MB = 256;
const OUTPUT_LIMIT = OUTPUT_LIMIT_MB * 1024 * 1024;
const ORIGIN_TIMEOUT_MS = 30_000;
const ROOT = resolve(import.meta.dirname, "../..");
const STORE_TAGS = ["refs/tags/ios-v*", "refs/tags/android-v*"];

const run = promisify(execFile);

async function git(args: string[], { env = {}, input = "", timeout = 0 } = {}): Promise<string> {
  const running = run("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", ...env },
    maxBuffer: OUTPUT_LIMIT,
    timeout,
  });

  // Git's exit says why it stopped reading, which a write to a closed pipe would hide.
  running.child.stdin?.on("error", () => null).end(input);
  const { stdout } = await running;
  return stdout.trimEnd();
}

async function succeeds(args: string[], env?: Record<string, string>): Promise<boolean> {
  return git(args, { env }).then(
    () => true,
    () => false,
  );
}

/** A clone without file contents would otherwise fetch what it lacks one object at a time. */
const WITHOUT_LAZY_FETCH = { GIT_NO_LAZY_FETCH: "1" };

function hasCommit(commit: string): Promise<boolean> {
  return succeeds(["cat-file", "-e", `${commit}^{commit}`], WITHOUT_LAZY_FETCH);
}

async function fetchRefs(refs: string[]) {
  const shallow = await git(["rev-parse", "--is-shallow-repository"]);

  // CI's checkout has two commits, so it asks for these alone. In a full clone that would cut the history.
  await git([
    "fetch",
    "--quiet",
    "--no-tags",
    ...(shallow === "true" ? ["--depth=1"] : []),
    "origin",
    ...refs,
  ]);
}

/** `<commit> <ref>` lines by ref; an annotated tag's second line (`^{}`) names its commit. */
function commitsByRef(lines: string): Map<string, string> {
  return new Map(
    lines
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split(/\s+/u))
      .map(([commit = "", ref = ""]) => [ref.replace("^{}", ""), commit]),
  );
}

type StoreRefs = {
  /** `main`'s newest commit, or null when this clone has none. */
  main: string | null;
  offline: boolean;
  /** Every build's tag (`ios-v2.14.0`) and its commit. */
  tags: Map<string, string>;
};

function toStoreRefs(refs: Map<string, string>, main: string, offline: boolean): StoreRefs {
  const tags = [...refs].filter(([ref]) => ref.startsWith("refs/tags/"));

  return {
    main: refs.get(main) ?? null,
    offline,
    tags: new Map(tags.map(([ref, commit]) => [ref.replace("refs/tags/", ""), commit])),
  };
}

async function localRefs(): Promise<Map<string, string>> {
  const format = "--format=%(objectname) %(refname)%0a%(*objectname) %(refname)";
  const lines = await git(["for-each-ref", format, "refs/remotes/origin/main", ...STORE_TAGS]);

  return commitsByRef(
    lines
      .split("\n")
      .filter((line) => !line.startsWith(" "))
      .join("\n"),
  );
}

/** The builds origin has, with their commits fetched, or the ones this clone has when origin can't be reached. */
export async function readStoreRefs(): Promise<StoreRefs> {
  const listed = await git(["ls-remote", "origin", "refs/heads/main", ...STORE_TAGS], {
    timeout: ORIGIN_TIMEOUT_MS,
  }).catch(() => null);

  if (listed === null) {
    return toStoreRefs(await localRefs(), "refs/remotes/origin/main", true);
  }

  const refs = commitsByRef(listed);
  const local = await localRefs();

  const missing = await Promise.all(
    [...refs].map(async ([ref, commit]) => {
      const known = ref.startsWith("refs/tags/") ? local.get(ref) === commit : true;
      return known && (await hasCommit(commit)) ? [] : [ref];
    }),
  );

  const wanted = missing
    .flat()
    .map((ref) => (ref.startsWith("refs/tags/") ? `+${ref}:${ref}` : ref));

  if (wanted.length > 0) {
    await fetchRefs(wanted);
  }

  return toStoreRefs(refs, "refs/heads/main", false);
}

/** The commit of a ref this clone has, or of a tag origin has. */
export async function commitOf(ref: string): Promise<string> {
  if (!(await succeeds(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]))) {
    await fetchRefs([`refs/tags/${ref}:refs/tags/${ref}`]);
  }

  return git(["rev-parse", "--verify", `${ref}^{commit}`]);
}

/** The repository's files, at a commit or as they are in the working tree. */
export type Files = {
  /** Every path in the folders, with an id that changes with its content when it's known. */
  list: (folders: string[]) => Promise<{ id: string; path: string }[]>;
  /** The files' contents, one after another. */
  readAll: (files: { id: string; path: string }[]) => Promise<string>;
};

export function filesAt(commit: string): Files {
  return {
    async list(folders) {
      const lines = await git(["ls-tree", "-r", commit, "--", ...folders]);

      return lines
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const [entry = "", path = ""] = line.split("\t");
          return { id: entry.split(" ").at(-1) ?? "", path };
        });
    },
    async readAll(files) {
      const input = files.map(({ id }) => `${id}\n`).join("");
      const partial = await succeeds(["config", "--get", "remote.origin.promisor"]);

      if (partial && files.length > 1) {
        // As git's own lazy fetch: told which commits this clone has, origin would leave their files out.
        const noop = ["-c", "fetch.negotiationAlgorithm=noop"];
        const options = ["--quiet", "--no-tags", "--no-write-fetch-head", "--filter=blob:none"];
        await git([...noop, "fetch", ...options, "--stdin", "origin"], { input });
      }

      const contents = await git(["cat-file", "--batch=%(objectname)"], { input });
      const ids = new Set(files.map(({ id }) => id));

      return contents
        .split("\n")
        .filter((line) => !ids.has(line))
        .join("\n");
    },
  };
}

export const workingTree: Files = {
  async list(folders) {
    const options = ["--cached", "--others", "--exclude-standard"];

    const [present, deleted] = await Promise.all([
      git(["ls-files", ...options, "--", ...folders]),
      git(["ls-files", "--deleted", "--", ...folders]),
    ]);

    const gone = new Set(deleted.split("\n"));

    return [...new Set(present.split("\n"))]
      .filter((path) => path && !gone.has(path))
      .map((path) => ({ id: path, path }));
  },
  async readAll(files) {
    const contents = await Promise.all(files.map(({ path }) => readFile(join(ROOT, path), "utf8")));
    return contents.join("\n");
  },
};

/** One file's content, or null when it isn't there. */
export async function readOne(files: Files, path: string): Promise<string | null> {
  const [file] = await files.list([path]);

  if (!file) {
    return null;
  }

  const content = await files.readAll([file]);
  return content.trimEnd();
}
