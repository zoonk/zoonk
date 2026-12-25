import { db, sql } from "@zoonk/db";

export async function run(query: string): Promise<Record<string, unknown>[]> {
  const { rows } = await db.execute<Record<string, unknown>>(sql.raw(query));
  return rows;
}
