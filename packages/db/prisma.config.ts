import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";
import {
  opensDatabase,
  requireCheckoutDatabase,
  requireSetUpDatabase,
} from "./src/checkout-database";
import { getUnpooledDatabaseUrl } from "./src/local-database";

if (existsSync(".env")) {
  process.loadEnvFile();
}

const databaseUrl = requireCheckoutDatabase(getUnpooledDatabaseUrl());

if (opensDatabase(process.argv.slice(2))) {
  await requireSetUpDatabase(databaseUrl);
}

// Prisma's CLI gives up connecting after 5 s by default, sooner than an idle Neon compute or a busy local server can answer:
// https://neon.com/docs/guides/prisma
const url = new URL(databaseUrl);
url.searchParams.set("connect_timeout", "30");

/** @public */
export default defineConfig({
  datasource: { url: url.href },
  // The regular seed, then core's seed of Library courses and personas, whose plans need core's planner. Prisma runs the seed
  // command without a shell, so `prisma:seed` chains them.
  migrations: { path: "src/prisma/migrations", seed: "pnpm run prisma:seed" },
  schema: "src/prisma",
});
