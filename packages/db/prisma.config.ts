import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";
import {
  opensDatabase,
  requireCheckoutDatabase,
  requireSetUpDatabase,
} from "./src/checkout-database";
import { columnTypesForContract } from "./src/column-types/column-types";
import { readEnumNames } from "./src/column-types/enum-names";
import { getUnpooledDatabaseUrl } from "./src/local-database";

if (existsSync(".env")) {
  process.loadEnvFile();
}

const databaseUrl = requireCheckoutDatabase(getUnpooledDatabaseUrl());

if (opensDatabase(process.argv.slice(2))) {
  await requireSetUpDatabase(databaseUrl);
}

/** @public */
export default definePrismaConfig({
  orm: defineConfig({
    contract: "./src/contract/*.prisma",
    db: { connection: databaseUrl },
    extensions: [columnTypesForContract(readEnumNames(join(import.meta.dirname, "src/contract")))],
    migrations: { dir: "src/migrations" },
    output: "src/generated/contract",
  }),
});
