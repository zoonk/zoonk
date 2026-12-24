import { existsSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Client, escapeIdentifier } from "pg";
import { requireCheckoutDatabase, requireLocalDatabase } from "./checkout-database";
import { getUnpooledDatabaseUrl } from "./local-database";
import { runPrisma } from "./run-prisma.mts";

/** Erases one of this checkout's local databases, then migrates it from nothing. Seed it afterwards. */
const environment = join(import.meta.dirname, "../.env");

if (existsSync(environment)) {
  process.loadEnvFile(environment);
}

const url = requireCheckoutDatabase(getUnpooledDatabaseUrl());
const name = requireLocalDatabase(url);

if (!process.argv.includes("--force")) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(`Erase every row of ${name}? Type its name to go on: `);
  terminal.close();

  if (answer !== name) {
    throw new Error(`${name} was left alone. Pass --force to skip the question.`);
  }
}

const client = new Client({ connectionString: url });
await client.connect();

const { rows } = await client.query<{ nspname: string }>(
  "SELECT nspname FROM pg_namespace WHERE nspname IN ('public', 'prisma')",
);

for (const { nspname } of rows) {
  // oxlint-disable-next-line no-await-in-loop -- One connection runs one statement at a time.
  await client.query(`DROP SCHEMA ${escapeIdentifier(nspname)} CASCADE`);
}

await client.query("CREATE SCHEMA public");
await client.end();
runPrisma(["db", "migrate", "--no-advance-ref"]);
