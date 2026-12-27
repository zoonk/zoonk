import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { requireDatabase } from "../../packages/db/src/checkout-database.ts";
import {
  type DatabaseMode,
  worktreeDatabaseName,
} from "../../packages/db/src/local-database-names.ts";
import { databaseName, query } from "./postgres.mts";
import { findDatabases } from "./set-up-databases.mts";
import { cloneDatabase, fillFromTemplate } from "./templates.mts";

const SERVER = new URL("postgres://postgres:postgres@localhost:5432/postgres");

/** Runs SQL inside one database; setup's `query` always connects to `postgres`. */
function psql({ database, sql }: { database: string; sql: string }) {
  return spawnSync("psql", ["-X", "-w", "-A", "-t", "-c", sql], {
    encoding: "utf8",
    env: {
      ...process.env,
      PGDATABASE: database,
      PGHOST: SERVER.hostname,
      PGPASSWORD: SERVER.password,
      PGUSER: SERVER.username,
    },
  });
}

const folders: string[] = [];
const databases: string[] = [];

function linkedWorktree(): string {
  const worktree = realpathSync(mkdtempSync(join(tmpdir(), "zoonk-databases-")));
  writeFileSync(join(worktree, ".git"), "gitdir: /checkout/.git/worktrees/example\n");
  folders.push(worktree);
  return worktree;
}

function databaseUrl(name: string): URL {
  databases.push(name);
  return new URL(`/${name}`, SERVER);
}

function databaseUrls(worktree: string): Record<DatabaseMode, URL> {
  const url = (mode: DatabaseMode) => databaseUrl(worktreeDatabaseName({ mode, worktree }));
  return { dev: url("dev"), e2e: url("e2e"), test: url("test") };
}

/** A table only the hand-made copy has, so a rebuilt copy would read as empty. */
async function createUnmarkedCopy(url: URL): Promise<void> {
  await query({ source: SERVER, sql: `CREATE DATABASE "${databaseName({ url })}"` });
  psql({ database: databaseName({ url }), sql: "CREATE TABLE made_before_setup (id int)" });
}

function hasHandMadeTable(url: URL): boolean {
  const sql = "SELECT to_regclass('made_before_setup') IS NOT NULL";
  return psql({ database: databaseName({ url }), sql }).stdout.trim() === "t";
}

afterEach(async () => {
  await Promise.all(
    databases
      .splice(0)
      .map((name) =>
        query({ source: SERVER, sql: `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)` }),
      ),
  );

  for (const folder of folders.splice(0)) {
    rmSync(folder, { force: true, recursive: true });
  }
});

describe(findDatabases, () => {
  it("adopts a worktree's copies that a command created before setup, keeping their rows", async () => {
    const worktree = linkedWorktree();
    const urls = databaseUrls(worktree);
    await Promise.all([createUnmarkedCopy(urls.dev), createUnmarkedCopy(urls.test)]);

    const found = await findDatabases({ isolated: true, urls, worktree });

    expect(found.map(({ mode, state }) => ({ mode, state }))).toStrictEqual([
      { mode: "dev", state: "adopted" },
      { mode: "test", state: "adopted" },
      { mode: "e2e", state: "fresh" },
    ]);

    expect(hasHandMadeTable(urls.dev)).toBe(true);
    expect(hasHandMadeTable(urls.test)).toBe(true);
  });

  it("keeps a database the primary checkout's setup didn't create", async () => {
    const primary = realpathSync(mkdtempSync(join(tmpdir(), "zoonk-databases-")));
    mkdirSync(join(primary, ".git"));
    folders.push(primary);
    const urls = databaseUrls(primary);
    await createUnmarkedCopy(urls.test);

    const found = await findDatabases({ isolated: false, urls, worktree: primary });

    expect(found.find(({ mode }) => mode === "test")).toMatchObject({ state: "kept" });
    expect(hasHandMadeTable(urls.test)).toBe(true);
  });
});

describe(fillFromTemplate, () => {
  it("builds once for worktrees that start together, and gives each its own rows", async () => {
    const template = databaseName({ url: databaseUrl(`zoonk_template_test_${process.pid}`) });
    const [first, second] = [databaseUrls(linkedWorktree()), databaseUrls(linkedWorktree())];
    const built: string[] = [];

    const fill = (urls: Record<DatabaseMode, URL>) =>
      fillFromTemplate({
        build: async ({ url }) => {
          built.push(databaseName({ url }));
          await createUnmarkedCopy(url);
        },
        clone: async ({ url }) => {
          await cloneDatabase({ from: template, source: SERVER, to: databaseName({ url }) });
        },
        databases: [{ url: urls.test }, { url: urls.e2e }],
        source: SERVER,
        template,
      });

    await Promise.all([fill(first), fill(second)]);

    expect(built).toHaveLength(1);

    const copies = [first.test, first.e2e, second.test, second.e2e];

    expect(copies.map((url) => hasHandMadeTable(url))).toStrictEqual([true, true, true, true]);

    psql({ database: databaseName({ url: first.test }), sql: "DROP TABLE made_before_setup" });

    expect(copies.map((url) => hasHandMadeTable(url))).toStrictEqual([false, true, true, true]);
  });
});

describe(requireDatabase, () => {
  it("stops a worktree's migration until setup has created its copy", async () => {
    const worktree = linkedWorktree();
    const url = databaseUrl(worktreeDatabaseName({ mode: "test", worktree }));

    await expect(requireDatabase(url.href, worktree)).rejects.toThrow("pnpm worktree:setup");

    await query({ source: SERVER, sql: `CREATE DATABASE "${databaseName({ url })}"` });

    await expect(requireDatabase(url.href, worktree)).resolves.toBeUndefined();
  });
});
