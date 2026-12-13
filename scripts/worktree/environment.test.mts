import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { opensDatabase, requireCheckoutDatabase } from "../../packages/db/src/checkout-database.ts";
import { worktreeDatabaseName } from "../../packages/db/src/local-database-names.ts";
import { getLocalDatabaseUrl } from "../../packages/db/src/local-database.ts";
import { requireDevelopmentDatabase } from "./databases.mts";
import { copyEnvironment, ownDevelopmentDatabaseUrl, writeEnvironment } from "./environment.mts";

function checkout(root: string, name: string): string {
  const path = join(root, name);
  mkdirSync(join(path, "apps", "main"), { recursive: true });
  mkdirSync(join(path, "packages"), { recursive: true });
  return path;
}

describe(copyEnvironment, () => {
  it("gives a worktree the primary checkout's Vercel and Turbo links and keeps the worktree's own files", () => {
    const root = mkdtempSync(join(tmpdir(), "zoonk-environment-"));
    const primary = checkout(root, "primary");
    const worktree = checkout(root, "worktree");
    const link = JSON.stringify({ orgId: "team_test", projectId: "prj_test" });

    mkdirSync(join(primary, "apps/main/.vercel"));
    writeFileSync(join(primary, "apps/main/.vercel/project.json"), link);
    writeFileSync(join(primary, "apps/main/.env"), "BLOB_STORE_ID=store_primary\n");
    writeFileSync(join(worktree, "apps/main/.env"), "BLOB_STORE_ID=store_worktree\n");
    mkdirSync(join(primary, ".turbo"));
    writeFileSync(join(primary, ".turbo/config.json"), '{"teamId":"team_test"}');

    copyEnvironment({ primary, worktree });

    expect(readFileSync(join(worktree, "apps/main/.vercel/project.json"), "utf8")).toBe(link);

    expect(readFileSync(join(worktree, ".turbo/config.json"), "utf8")).toBe(
      '{"teamId":"team_test"}',
    );

    expect(readFileSync(join(worktree, "apps/main/.env"), "utf8")).toBe(
      "BLOB_STORE_ID=store_worktree\n",
    );
  });
});

const databaseCheckouts: string[] = [];

function databaseCheckout(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "zoonk-environment-")));
  databaseCheckouts.push(root);
  mkdirSync(join(root, "packages/db"), { recursive: true });
  return root;
}

function writeDatabaseUrl({ url, worktree }: { url: string; worktree: string }): string {
  writeFileSync(join(worktree, "packages/db/.env"), `DATABASE_URL_UNPOOLED=${url}\n`);
  return worktree;
}

afterEach(() => {
  for (const root of databaseCheckouts.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

describe(getLocalDatabaseUrl, () => {
  it("uses the same isolated names as setup for each database in a linked checkout", () => {
    const worktree = databaseCheckout();
    writeFileSync(join(worktree, ".git"), "gitdir: /checkout/.git/worktrees/example\n");

    for (const mode of ["dev", "test", "e2e"] as const) {
      const expected = worktreeDatabaseName({ mode, worktree });

      expect(new URL(getLocalDatabaseUrl(mode, worktree)).pathname).toBe(`/${expected}`);
    }
  });

  it("keeps the standard database names in a primary checkout", () => {
    const primary = databaseCheckout();
    mkdirSync(join(primary, ".git"));

    expect(new URL(getLocalDatabaseUrl("dev", primary)).pathname).toBe("/zoonk");
    expect(new URL(getLocalDatabaseUrl("test", primary)).pathname).toBe("/zoonk_test");
    expect(new URL(getLocalDatabaseUrl("e2e", primary)).pathname).toBe("/zoonk_e2e");
  });
});

describe(requireDevelopmentDatabase, () => {
  it("stops an unconfigured linked checkout with the setup command", async () => {
    const worktree = databaseCheckout();
    writeFileSync(join(worktree, ".git"), "gitdir: /checkout/.git/worktrees/example\n");

    await expect(requireDevelopmentDatabase(worktree)).rejects.toThrow("pnpm worktree:setup");
  });

  it("leaves the primary checkout's database alone", async () => {
    const primary = databaseCheckout();
    mkdirSync(join(primary, ".git"));

    await expect(requireDevelopmentDatabase(primary)).resolves.toBeNull();
  });

  it("leaves explicitly configured databases on another server alone", async () => {
    const worktree = databaseCheckout();
    writeFileSync(join(worktree, ".git"), "gitdir: /checkout/.git/worktrees/example\n");
    writeDatabaseUrl({ url: "postgres://user:secret@db.example.test/zoonk", worktree });

    await expect(requireDevelopmentDatabase(worktree)).resolves.toBeNull();
  });
});

describe(ownDevelopmentDatabaseUrl, () => {
  it("returns the URL of the worktree's own development copy", () => {
    const worktree = databaseCheckout();
    const name = worktreeDatabaseName({ mode: "dev", worktree });
    const url = `postgres://postgres:postgres@localhost:5432/${name}?connect_timeout=30`;

    expect(ownDevelopmentDatabaseUrl(writeDatabaseUrl({ url, worktree }))).toBe(url);
  });

  it("ignores the primary checkout's database, another worktree's copy and other servers", () => {
    const worktree = databaseCheckout();
    const own = worktreeDatabaseName({ mode: "dev", worktree });
    const other = worktreeDatabaseName({ mode: "dev", worktree: "/elsewhere" });

    const urls = [
      "postgres://postgres:postgres@localhost:5432/zoonk",
      `postgres://postgres:postgres@localhost:5432/${other}`,
      `postgres://postgres:postgres@db.example.com:5432/${own}`,
      `postgres://postgres:postgres@localhost:5432/${own}?host=db.example.com`,
    ];

    expect(
      urls.map((url) => ownDevelopmentDatabaseUrl(writeDatabaseUrl({ url, worktree }))),
    ).toStrictEqual([null, null, null, null]);
  });

  it("ignores a checkout without a database environment", () => {
    expect(ownDevelopmentDatabaseUrl(databaseCheckout())).toBeNull();
  });
});

function linkedWorktree(): string {
  const worktree = databaseCheckout();
  writeFileSync(join(worktree, ".git"), "gitdir: /checkout/.git/worktrees/example\n");
  return worktree;
}

describe(opensDatabase, () => {
  it("checks the Prisma commands that open the database, wherever options sit", () => {
    for (const argv of [
      ["migrate", "deploy"],
      ["migrate", "reset", "--force"],
      ["--config", "prisma.config.ts", "migrate", "deploy"],
      ["db", "seed"],
      ["studio"],
      ["migrate", "diff", "--from-config-datasource", "--to-schema", "src/prisma"],
    ]) {
      expect(opensDatabase(argv)).toBe(true);
    }
  });

  it("leaves commands that read no database alone", () => {
    for (const argv of [
      ["generate"],
      ["validate"],
      ["format"],
      ["--version"],
      ["migrate", "--help"],
      ["migrate", "deploy", "-h"],
      ["migrate", "diff", "--from-empty", "--to-schema", "src/prisma"],
    ]) {
      expect(opensDatabase(argv)).toBe(false);
    }
  });
});

describe(requireCheckoutDatabase, () => {
  it("refuses another checkout's local database in a worktree, naming both", () => {
    const worktree = linkedWorktree();
    const other = worktreeDatabaseName({ mode: "dev", worktree: "/elsewhere" });

    for (const url of [
      "postgres://postgres:postgres@localhost:5432/zoonk",
      "postgresql://postgres:postgres@127.0.0.1/zoonk_test",
      `postgres://postgres:postgres@localhost:5432/${other}`,
      "postgres://postgres@localhost/zoonk?port=5432",
      "postgres://postgres@LOCALHOST/zoonk",
      "postgres://postgres@db.example.test/zoonk?host=localhost",
      "postgres://postgres@localhost/zoonk?host=/tmp",
      "postgres:///zoonk",
    ]) {
      expect(() => requireCheckoutDatabase(url, worktree)).toThrow(
        worktreeDatabaseName({ mode: "dev", worktree }),
      );
    }

    expect(() =>
      requireCheckoutDatabase("postgres://postgres:postgres@localhost:5432/zoonk", worktree),
    ).toThrow("names the local database zoonk,");
  });

  it("lets a worktree use its own databases, its test runs' copies and other servers", () => {
    const worktree = linkedWorktree();
    const own = (mode: "dev" | "e2e" | "test") => worktreeDatabaseName({ mode, worktree });

    const urls = [
      `postgres://postgres:postgres@localhost:5432/${own("dev")}?connect_timeout=30`,
      `postgres://postgres:postgres@localhost:5432/${own("e2e")}`,
      `postgres://postgres:postgres@localhost:5432/${own("test")}_run_4242`,
      "postgres://user:secret@db.example.test/zoonk",
    ];

    expect(urls.map((url) => requireCheckoutDatabase(url, worktree))).toStrictEqual(urls);
  });

  it("leaves the primary checkout's database alone", () => {
    const primary = databaseCheckout();
    mkdirSync(join(primary, ".git"));
    const url = "postgres://postgres:postgres@localhost:5432/zoonk";

    expect(requireCheckoutDatabase(url, primary)).toBe(url);
  });
});

function app({
  dependencies,
  name,
  worktree,
}: {
  dependencies: object;
  name: string;
  worktree: string;
}): string {
  const directory = join(worktree, "apps", name);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "package.json"), JSON.stringify({ dependencies }));
  return join(directory, ".env");
}

function readUrl(path: string): string | undefined {
  return existsSync(path) ? parseEnv(readFileSync(path, "utf8")).DATABASE_URL : undefined;
}

describe(writeEnvironment, () => {
  it("points an app that reads the database at the worktree's copy even when it has no .env", () => {
    const worktree = databaseCheckout();
    const reader = app({ dependencies: { "@zoonk/db": "workspace:*" }, name: "main", worktree });
    const other = app({ dependencies: {}, name: "blog", worktree });
    const name = worktreeDatabaseName({ mode: "dev", worktree });

    writeEnvironment({
      source: new URL("postgres://postgres:postgres@localhost:5432/zoonk"),
      worktree,
    });

    expect(readUrl(reader)).toBe(`postgres://postgres:postgres@localhost:5432/${name}`);
    expect(existsSync(other)).toBe(false);
  });
});
