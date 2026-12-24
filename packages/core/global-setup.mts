import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { oncePerRun } from "@zoonk/testing/once-per-run";
import { readLibrarySource } from "../../scripts/worktree/library-source.mts";
import { setupSeededTestDatabase } from "../db/src/test-database";

function seedTestLibrary(url: string): void {
  const expected = decodeURIComponent(new URL(url).pathname.slice(1));

  const script = `
    import { prisma, queryRows, sql } from "@zoonk/db";
    import { writeSeedLibrary } from "@zoonk/db/prisma/seed";
    async function seed() {
      const [database] = await queryRows(sql\`SELECT current_database()::text AS name\`, { name: "pg/text@1" });
      if (database?.name !== process.env.CORE_TEST_DATABASE_NAME) {
        throw new Error("Core library setup must use the disposable Library template.");
      }
      await writeSeedLibrary(prisma);
      await prisma.close();
    }
    seed().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });`;

  const started = performance.now();

  const result = spawnSync(
    process.execPath,
    [createRequire(import.meta.url).resolve("tsx/cli"), "--eval", script],
    {
      cwd: import.meta.dirname,
      env: {
        ...process.env,
        CORE_TEST_DATABASE_NAME: expected,
        DATABASE_URL: url,
        DATABASE_URL_UNPOOLED: url,
      },
      stdio: "inherit",
    },
  );

  if (result.error || result.status !== 0) {
    throw new Error("Core library setup failed.", { cause: result.error });
  }

  process.stdout.write(`[core-library-setup] ${Math.round(performance.now() - started)} ms\n`);
}

async function setupCoreDatabase(): Promise<() => Promise<void>> {
  const source = await readLibrarySource(resolve(import.meta.dirname, "../.."));
  // The blueprint changes dates in Brasília and the seed stamps the last check on it.
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    new Date(),
  );

  return setupSeededTestDatabase({ key: `${source}:${day}`, prepare: seedTestLibrary });
}

export default oncePerRun("core-database", setupCoreDatabase);
