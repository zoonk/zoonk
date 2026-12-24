import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { requireCheckoutDatabase } from "./checkout-database";
import { getUnpooledDatabaseUrl } from "./local-database";
import { runNode, runPrisma } from "./run-prisma.mts";

/**
 * Brings a database up to this checkout's schema. One that Prisma 7 migrated has its history finished
 * by Prisma 7 first, then it's signed at the baseline, which is where that history ends: signing
 * checks the whole schema and changes no table. From then on only Prisma 8 migrates it.
 */
const directory = join(import.meta.dirname, "..");
const migrations = join(directory, "src/migrations/app");

if (existsSync(join(directory, ".env"))) {
  process.loadEnvFile(join(directory, ".env"));
}

const url = requireCheckoutDatabase(getUnpooledDatabaseUrl());

/** An idle Neon compute takes longer to answer than most defaults allow: https://neon.com/docs/guides/prisma */
const CONNECT_TIMEOUT_MS = 30_000;

async function isMigratedByPrisma7(connectionString: string): Promise<boolean> {
  const client = new Client({ connectionString, connectionTimeoutMillis: CONNECT_TIMEOUT_MS });
  await client.connect();

  try {
    const { rows } = await client.query<{ history: boolean; signatures: boolean }>(
      "SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS history, to_regclass('prisma.signatures') IS NOT NULL AS signatures",
    );

    if (!rows[0]?.history) {
      return false;
    }

    const signed = rows[0].signatures
      ? await client.query("SELECT 1 FROM prisma.signatures LIMIT 1")
      : null;

    return !signed?.rowCount;
  } finally {
    await client.end();
  }
}

const generate = join(directory, "../../scripts/dev/prisma-generate.mts");

// Prisma migrates to the generated contract. A release checks out this package without the generator.
if (existsSync(generate)) {
  runNode([generate]);
} else {
  runNode(["src/column-types/write-contract-types.mts"]);
  runPrisma(["contract", "emit"]);
}

if (await isMigratedByPrisma7(url)) {
  const baseline = readdirSync(migrations).find((name) => name.endsWith("_baseline"));

  if (!baseline) {
    throw new Error("The baseline migration is missing");
  }

  runPrisma(["migrate", "deploy", "--config", "prisma7.config.ts"], "@prisma/prisma7");
  runPrisma(["db", "sign", join("src/migrations/app", baseline), "--no-advance-ref"]);
}

runPrisma(["db", "migrate", "--no-advance-ref"]);
