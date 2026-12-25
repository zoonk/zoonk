import { existsSync } from "node:fs";
import { Client } from "pg";
import { migrateDatabase } from "./_migrations/migrate-database";
import { isLocalDatabase, requireCheckoutDatabase, requireDatabase } from "./checkout-database";
import { getUnpooledDatabaseUrl } from "./local-database";

async function emptyDatabase(url: string): Promise<void> {
  if (!isLocalDatabase(url)) {
    throw new Error("Only a database on this machine can be reset.");
  }

  const client = new Client({ connectionString: url });
  await client.connect();

  try {
    await client.query(`
      DROP SCHEMA IF EXISTS drizzle CASCADE;
      DROP SCHEMA IF EXISTS public CASCADE;
      CREATE SCHEMA public;`);
  } finally {
    await client.end();
  }
}

if (existsSync(".env")) {
  process.loadEnvFile();
}

const url = requireCheckoutDatabase(getUnpooledDatabaseUrl());
await requireDatabase(url);

if (process.argv.includes("--reset")) {
  await emptyDatabase(url);
}

await migrateDatabase(url);
