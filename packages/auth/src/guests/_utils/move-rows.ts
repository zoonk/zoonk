import {
  type AnyPgColumn,
  type PgTable,
  type SQL,
  type TransactionClient,
  getColumns,
  sql,
} from "@zoonk/db";

export type GuestLinkContext = {
  guestUserId: string;
  transaction: TransactionClient;
  userId: string;
};

function toNames(columns: AnyPgColumn[]) {
  return sql.join(
    columns.map((column) => sql.identifier(column.name)),
    sql`, `,
  );
}

/**
 * What an `INSERT … SELECT` that gives the guest's rows to the account names, read from the table so
 * a column added later moves too. `values` replaces what a column moves with.
 */
export function movedColumns({
  table,
  userId,
  values = {},
}: {
  table: PgTable;
  userId: string;
  values?: Record<string, SQL>;
}) {
  const columns = Object.values(getColumns(table));
  const moved: Record<string, SQL> = { user_id: sql`${userId}::uuid`, ...values };

  return {
    names: toNames(columns),
    values: sql.join(
      columns.map((column) => moved[column.name] ?? sql.identifier(column.name)),
      sql`, `,
    ),
  };
}

/** The `SET` of a clash the guest's row wins whole. The account's row keeps its id, which other rows name. */
export function takeGuestRow(table: PgTable) {
  const names = Object.values(getColumns(table)).map((column) => column.name);

  return sql.join(
    names
      .filter((name) => name !== "id")
      .map((name) => sql`${sql.identifier(name)} = EXCLUDED.${sql.identifier(name)}`),
    sql`, `,
  );
}

/**
 * Deletes and reinserts in one statement, so a row the account writes meanwhile meets the guest's at
 * the unique key. On a row both have, `update` says what the account's becomes; without it, it stays.
 */
export async function moveRows(
  { guestUserId, transaction, userId }: GuestLinkContext,
  {
    key,
    table,
    update,
    values,
  }: {
    /** What the table is unique by, with its owner. */
    key: AnyPgColumn[];
    table: PgTable;
    update?: SQL;
    values?: Record<string, SQL>;
  },
) {
  const moved = movedColumns({ table, userId, values });
  const target = sql.join([sql`user_id`, ...(key.length > 0 ? [toNames(key)] : [])], sql`, `);

  await transaction.execute(sql`
    WITH guest_rows AS (
      DELETE FROM ${table} WHERE user_id = ${guestUserId}::uuid RETURNING *
    )
    INSERT INTO ${table} (${moved.names})
    SELECT ${moved.values} FROM guest_rows
    ORDER BY ${target}
    ON CONFLICT ${update ? sql`(${target}) DO UPDATE SET ${update}` : sql`DO NOTHING`}
  `);
}
