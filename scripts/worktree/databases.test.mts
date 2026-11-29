import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { requireSetUpDatabase } from "../../packages/db/src/checkout-database.ts";
import {
  type DatabaseMode,
  worktreeDatabaseName,
} from "../../packages/db/src/local-database-names.ts";
import { prepareDatabases } from "./databases.mts";
import { query } from "./postgres.mts";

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

const hasPostgres = psql({ database: "postgres", sql: "SELECT 1" }).status === 0;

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

function readMark(url: URL): Promise<string> {
  return query({
    source: SERVER,
    sql: `SELECT shobj_description(oid, 'pg_database')::jsonb->>'worktree' FROM pg_database WHERE datname = '${databaseName(url)}'`,
  });
}

function databaseName(url: URL): string {
  return url.pathname.slice(1);
}

/** A table only the hand-made copy has, so a rebuilt copy reads as empty. */
async function createUnmarkedCopy(url: URL): Promise<void> {
  await query({ source: SERVER, sql: `CREATE DATABASE "${databaseName(url)}"` });
  psql({ database: databaseName(url), sql: "CREATE TABLE made_before_setup (id int)" });
}

function hasHandMadeTable(url: URL): boolean {
  const sql = "SELECT to_regclass('made_before_setup') IS NOT NULL";
  return psql({ database: databaseName(url), sql }).stdout.trim() === "t";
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

describe.skipIf(!hasPostgres)(prepareDatabases, () => {
  it("rebuilds a worktree's copy that a command created before setup", async () => {
    const worktree = linkedWorktree();
    const urls = databaseUrls(worktree);
    await createUnmarkedCopy(urls.test);

    const prepared = await prepareDatabases({
      isolated: true,
      source: databaseUrl(`zoonk_missing_source_${process.pid}`),
      urls,
      worktree,
    });

    expect(prepared.map(({ fresh, mode }) => ({ fresh, mode }))).toStrictEqual([
      { fresh: true, mode: "dev" },
      { fresh: true, mode: "test" },
      { fresh: true, mode: "e2e" },
    ]);

    await expect(readMark(urls.test)).resolves.toBe(worktree);
    expect(hasHandMadeTable(urls.test)).toBe(false);
  });

  it("keeps a database the primary checkout's setup didn't create", async () => {
    const primary = realpathSync(mkdtempSync(join(tmpdir(), "zoonk-databases-")));
    folders.push(primary);
    const urls = databaseUrls(primary);
    await createUnmarkedCopy(urls.test);

    const prepared = await prepareDatabases({
      isolated: false,
      source: urls.dev,
      urls,
      worktree: primary,
    });

    expect(prepared.find(({ mode }) => mode === "test")?.fresh).toBe(false);
    expect(hasHandMadeTable(urls.test)).toBe(true);
  });
});

describe.skipIf(!hasPostgres)(requireSetUpDatabase, () => {
  it("stops a worktree's Prisma command until setup has created its copy", async () => {
    const worktree = linkedWorktree();
    const url = databaseUrl(worktreeDatabaseName({ mode: "test", worktree }));

    await expect(requireSetUpDatabase(url.href, worktree)).rejects.toThrow("pnpm worktree:setup");

    await query({ source: SERVER, sql: `CREATE DATABASE "${databaseName(url)}"` });

    await expect(requireSetUpDatabase(url.href, worktree)).resolves.toBeUndefined();
  });
});
