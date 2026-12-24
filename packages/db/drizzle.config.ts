import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
import { requireCheckoutDatabase } from "./src/checkout-database";
import { getUnpooledDatabaseUrl } from "./src/local-database";

process.env.ZOONK_WRITING_MIGRATION = "1";

if (existsSync(".env")) {
  process.loadEnvFile();
}

/** @public */
export default defineConfig({
  // Only `db:studio` connects.
  dbCredentials: { url: requireCheckoutDatabase(getUnpooledDatabaseUrl()) },
  dialect: "postgresql",
  out: "./src/migrations",
  schema: "./src/tables/index.ts",
});
