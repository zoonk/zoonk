import { type TransactionClient, queryRows, sql } from "@zoonk/db";

/** Ids for rows a change will add, from the database as its own rows' are, so they sort by when they were made. */
export async function newRowIds(db: TransactionClient, count: number): Promise<string[]> {
  const rows = await queryRows(
    sql`SELECT uuidv7()::text AS id FROM generate_series(1, ${count}::int)`,
    { id: "pg/text@1" },
    db,
  );

  return rows.map((row) => row.id);
}

export async function newRowId(db: TransactionClient): Promise<string> {
  const [id] = await newRowIds(db, 1);

  if (!id) {
    throw new Error("The database made no id");
  }

  return id;
}
