import { existsSync } from "node:fs";
import { defineConfig } from "@prisma/prisma7/config";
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
  migrations: { path: "src/prisma/migrations" },
  schema: "src/prisma",
});
