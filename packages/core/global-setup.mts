import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { oncePerRun } from "@zoonk/testing/once-per-run";
import setupTestDatabase from "../db/src/test-database";
import { getTestRunEnvironment } from "../db/src/test-environment";

function seedRunLibrary(): void {
  const environment = getTestRunEnvironment();
  const expected = decodeURIComponent(new URL(environment.DATABASE_URL ?? "").pathname.slice(1));

  const script = `
    import { prisma } from "@zoonk/db";
    import { writeSeedLibrary } from "@zoonk/db/prisma/seed";
    async function seed() {
      const [database] = await prisma.$queryRaw\`SELECT current_database() AS name\`;
      if (database?.name !== process.env.CORE_TEST_DATABASE_NAME) {
        throw new Error("Core library setup must use this run's cloned test database.");
      }
      await writeSeedLibrary(prisma);
      await prisma.$disconnect();
    }
    seed().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });`;

  const started = performance.now();

  const result = spawnSync(
    process.execPath,
    [createRequire(import.meta.url).resolve("tsx/cli"), "--eval", script],
    {
      cwd: import.meta.dirname,
      env: { ...process.env, ...environment, CORE_TEST_DATABASE_NAME: expected },
      stdio: "inherit",
    },
  );

  if (result.error || result.status !== 0) {
    throw new Error("Core library setup failed.", { cause: result.error });
  }

  process.stdout.write(`[core-library-setup] ${Math.round(performance.now() - started)} ms\n`);
}

async function setupCoreDatabase(): Promise<() => Promise<void>> {
  const teardown = await setupTestDatabase();

  try {
    seedRunLibrary();
    return teardown;
  } catch (error) {
    await teardown();
    throw error;
  }
}

export default oncePerRun("core-database", setupCoreDatabase);
