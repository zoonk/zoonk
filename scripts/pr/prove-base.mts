import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { worktreeDatabaseName } from "../../packages/db/src/local-database-names.ts";
import { localSource } from "../worktree/environment.mts";
import { query } from "../worktree/postgres.mts";
import { git } from "./provenance.mts";

const ROOT = join(homedir(), ".cache", "zoonk", "prove-base");

export type BaseCheckout = { branch: string; lock: string; owner: string; path: string };

/**
 * The base side's checkout belongs to the checkout that proves, never to a commit: its databases,
 * E2E ports and build cache are named after its path, so the same path keeps them warm between
 * runs, and two agents never share one. Its branch's last segment is unique on the machine, since
 * Portless names the base's URLs after it.
 */
export function baseCheckoutOf(owner: string): BaseCheckout {
  const id = createHash("sha256").update(realpathSync(owner)).digest("hex").slice(0, 12);

  return {
    branch: `prove-base/${id}`,
    lock: join(ROOT, `${id}.lock`),
    // `pnpm worktree:sweep` removes the base checkout once the checkout this file names is gone.
    owner: join(ROOT, `${id}.owner`),
    path: join(ROOT, id),
  };
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

export function lockBase(base: BaseCheckout): () => void {
  mkdirSync(ROOT, { recursive: true });

  try {
    writeFileSync(base.lock, String(process.pid), { flag: "wx" });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) {
      throw error;
    }

    const holder = Number(readFileSync(base.lock, "utf8"));

    if (holder !== process.pid && isRunning(holder)) {
      throw new Error(
        `Another pr:prove from this checkout is running (process ${holder}). Wait for it, then run again.`,
        { cause: error },
      );
    }

    writeFileSync(base.lock, String(process.pid));
  }

  const release = () => {
    if (existsSync(base.lock) && readFileSync(base.lock, "utf8") === String(process.pid)) {
      rmSync(base.lock, { force: true });
    }
  };

  process.once("exit", release);
  return release;
}

type Stamp = { commit: string; lockfile: string };

const stampPath = (base: BaseCheckout) => join(base.path, "tmp", "prove-setup.json");

async function lockfileHash(checkout: string): Promise<string> {
  return createHash("sha256")
    .update(await readFile(join(checkout, "pnpm-lock.yaml")))
    .digest("hex");
}

function isStamp(value: unknown): value is Stamp {
  return (
    typeof value === "object" &&
    value !== null &&
    "commit" in value &&
    typeof value.commit === "string" &&
    "lockfile" in value &&
    typeof value.lockfile === "string"
  );
}

async function readStamp(base: BaseCheckout): Promise<Stamp | undefined> {
  const text = await readFile(stampPath(base), "utf8").catch(() => "");

  try {
    const stamp: unknown = JSON.parse(text);
    return isStamp(stamp) ? stamp : undefined;
  } catch {
    return undefined;
  }
}

async function isAncestor({
  ancestor,
  commit,
  repository,
}: {
  ancestor: string;
  commit: string;
  repository: string;
}): Promise<boolean> {
  return git(repository, ["merge-base", "--is-ancestor", ancestor, commit]).then(
    () => true,
    () => false,
  );
}

/**
 * A base older than the one its databases were migrated for can't use them, since they hold
 * migrations its tree lacks. Nothing but this tool uses them, so they go and setup makes them again.
 */
async function dropDatabases({ owner, path }: { owner: string; path: string }): Promise<void> {
  const common = await git(owner, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const source = localSource(realpathSync(dirname(common)));

  if (!source) {
    return;
  }

  for (const mode of ["dev", "test", "e2e"] as const) {
    const name = worktreeDatabaseName({ mode, worktree: realpathSync(path) });
    // oxlint-disable-next-line no-await-in-loop -- one at a time, so a failure names its database
    await query({ source, sql: `DROP DATABASE IF EXISTS "${name}"` });
  }
}

/**
 * Leaves nothing of an earlier run but ignored files (dependencies, builds, `tmp/`), so a run
 * reuses them, and sets the checkout up again only when the commit moved back or the lockfile changed.
 */
export async function prepareBase({
  base,
  commit,
  owner,
  setUp,
}: {
  base: BaseCheckout;
  commit: string;
  owner: string;
  setUp: (path: string) => Promise<void>;
}): Promise<{ setUp: boolean }> {
  await mkdir(ROOT, { recursive: true });
  await writeFile(base.owner, realpathSync(owner));

  if (existsSync(join(base.path, ".git"))) {
    await git(base.path, ["checkout", "--quiet", "--force", "-B", base.branch, commit]);
    await git(base.path, ["clean", "-fdq"]);
  } else {
    await git(owner, ["worktree", "prune"]);

    await git(owner, [
      "worktree",
      "add",
      "--quiet",
      "--force",
      "-B",
      base.branch,
      base.path,
      commit,
    ]);
  }

  const [stamp, lockfile] = await Promise.all([readStamp(base), lockfileHash(base.path)]);

  if (
    stamp?.lockfile === lockfile &&
    (await isAncestor({ ancestor: stamp.commit, commit, repository: owner }))
  ) {
    await writeStamp(base, { commit, lockfile });
    return { setUp: false };
  }

  if (stamp) {
    await dropDatabases({ owner, path: base.path });
  }

  await setUp(base.path);
  await writeStamp(base, { commit, lockfile });
  return { setUp: true };
}

async function writeStamp(base: BaseCheckout, stamp: Stamp): Promise<void> {
  await mkdir(join(base.path, "tmp"), { recursive: true });
  await writeFile(stampPath(base), JSON.stringify(stamp));
}

/** Removes the base checkout; the next `pnpm worktree:setup` anywhere drops its databases. */
export async function removeBase({ base, owner }: { base: BaseCheckout; owner: string }) {
  if (existsSync(base.path)) {
    await git(owner, ["worktree", "remove", "--force", base.path]);
  }

  await git(owner, ["branch", "-D", base.branch]).catch(() => "");
  await rm(base.owner, { force: true });
}
