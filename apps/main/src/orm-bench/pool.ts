// @ts-nocheck
import { createDatabasePool } from "../../../../packages/db/src/pool";
import { attachDatabasePool } from "@vercel/functions";
let pool;
export function newPool() { if (!pool) { pool = createDatabasePool(process.env.DATABASE_URL); attachDatabasePool(pool); } return pool; }
