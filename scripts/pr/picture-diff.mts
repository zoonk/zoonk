import { commitIncludes, git, notInHistory } from "./provenance.mts";

const GIT_USAGE = 129;

export type Change = { file: string; status: string };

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

type Shows = (change: Change, before: string) => Promise<boolean>;

async function mergeScreenBase({
  commit,
  main,
  repository,
}: {
  commit: string;
  main: string;
  repository: string;
}): Promise<string> {
  const args = ["merge-tree", "--write-tree", "--no-messages"];

  const merged = async (options: string[]) =>
    git(repository, [...args, ...options, commit, main]).catch((error: unknown) => {
      // Merge-tree exits 1 on conflicts and still writes the projected tree.
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 1 &&
        "stdout" in error &&
        typeof error.stdout === "string"
      ) {
        return error.stdout;
      }

      throw error;
    });

  const output = await merged(["-Xours"]).catch(async (error: unknown) => {
    // Older Git supports merge-tree but lacks its strategy option.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === GIT_USAGE
    ) {
      return merged([]);
    }

    throw error;
  });

  const [tree] = output.split("\n", 1);

  if (!tree) {
    throw new Error("Git did not return a tree for the picture's merge base.");
  }

  return tree;
}

async function changedBy({
  commit,
  file,
  main,
  repository,
}: {
  commit: string;
  file: string;
  main?: string;
  repository: string;
}): Promise<string | undefined> {
  const path = `:(literal)${file}`;

  const log = await git(repository, [
    "log",
    "--first-parent",
    "-1",
    "--format=%P%n%h %s",
    `${commit}..HEAD`,
    "--",
    path,
  ]);

  const [parents = "", label] = log.split("\n");
  const [, incoming, extra] = parents.split(" ");

  // Taking main's entire file in a merge counts as upstream. A later ordinary commit
  // with those same bytes still counts as a change by the PR.
  if (
    main &&
    incoming &&
    !extra &&
    (await commitIncludes({ ancestor: incoming, commit: main, repository })) &&
    !(await git(repository, ["diff", "--name-only", incoming, "HEAD", "--", path]))
  ) {
    return undefined;
  }

  return label ? `${file} (${label})` : file;
}

async function pictureChange({
  before,
  commit,
  main,
  paths,
  repository,
  shows,
}: {
  before: string;
  commit: string;
  main?: string;
  paths: string[];
  repository: string;
  shows?: Shows;
}): Promise<string | undefined> {
  const [changes, sinceCapture] = await Promise.all([
    changedFiles({ commit: before, paths, repository }),
    before === commit ? undefined : changedFiles({ commit, paths, repository }),
  ]);

  const changed = sinceCapture && new Set(sinceCapture.map(({ file }) => file));

  const candidates = changes.filter(({ file }) => !changed || changed.has(file));

  const shown = await Promise.all(
    candidates.map(async (change) => shows?.(change, before) ?? true),
  );

  for (const [index, { file }] of candidates.entries()) {
    if (shown[index]) {
      // oxlint-disable-next-line no-await-in-loop -- Stop once a file outdates the picture.
      const reason = await changedBy({ commit, file, main, repository });

      if (reason !== undefined) {
        return reason;
      }
    }
  }

  return undefined;
}

async function mergedMain(repository: string): Promise<string | undefined> {
  const ref = "refs/remotes/origin/main";
  const known = await git(repository, ["rev-parse", "--verify", "--quiet", ref]).catch(() => "");

  if (!known) {
    return undefined;
  }

  const [head, base] = await Promise.all([
    git(repository, ["rev-parse", "HEAD"]),
    git(repository, ["merge-base", "HEAD", known]),
  ]);

  return head === base ? undefined : base;
}

export function pictureDiff({
  ignoreMain,
  repository,
}: {
  ignoreMain: boolean;
  repository: string;
}) {
  const projected = new Map<string, Promise<string>>();
  const main = ignoreMain ? mergedMain(repository) : undefined;

  const beforeMain = async (commit: string, base: string) => {
    const includesMain = await commitIncludes({ ancestor: base, commit, repository });

    return includesMain ? commit : mergeScreenBase({ commit, main: base, repository });
  };

  return async ({ commit, paths, shows }: { commit: string; paths: string[]; shows?: Shows }) => {
    const missing = await notInHistory({ commit, repository });

    if (missing) {
      return missing;
    }

    const base = await main;

    const before =
      projected.get(commit) ?? (base ? beforeMain(commit, base) : Promise.resolve(commit));

    projected.set(commit, before);

    return pictureChange({ before: await before, commit, main: base, paths, repository, shows });
  };
}
