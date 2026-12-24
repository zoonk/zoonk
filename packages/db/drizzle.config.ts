import { defineConfig } from "drizzle-kit";

process.env.ZOONK_WRITING_MIGRATION = "1";

/** @public */
export default defineConfig({
  dialect: "postgresql",
  out: "./src/migrations",
  schema: "./src/tables/index.ts",
});
