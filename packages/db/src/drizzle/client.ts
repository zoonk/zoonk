// @ts-nocheck
import { databaseUrl } from "#database-url";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { createDatabasePool } from "../pool";
import { relations } from "./relations";
import * as schema from "./schema";

function createClient() {
  const pool = createDatabasePool(databaseUrl());
  attachDatabasePool(pool);
  return drizzle({ client: pool, jit: true, relations });
}

globalThis.zoonkDrizzle ??= createClient();
export const db = globalThis.zoonkDrizzle;
export { schema };
