import { db, sql } from "@zoonk/db";

/** Of the company in every table it's in. What a change writes in the history isn't what it did. */
const SAYS_SO = new Set(["teams_histories"]);

let listed: Promise<string[]> | null = null;

async function listTables(): Promise<string[]> {
  const { rows } = await db.execute<{ name: string }>(sql`
    select table_name as name
    from information_schema.columns
    where table_schema = 'public' and column_name = 'organization_id'
    order by table_name
  `);

  return rows.map(({ name }) => name).filter((name) => !SAYS_SO.has(name));
}

/** One mark for each table, which moves when any of the company's rows in it does. A row only held doesn't. */
export async function markRows(organizationId: string): Promise<string> {
  listed ??= listTables();
  const names = await listed;

  const marks = names.map(
    (name) => sql`
      select ${name} as name, md5(string_agg(said, '' order by said)) as mark
      from (
        select (to_jsonb(one) - 'updated_at')::text as said
        from ${sql.identifier(name)} as one
        where organization_id = ${organizationId}
      ) as rows
    `,
  );

  const { rows } = await db.execute<{ mark: string | null; name: string }>(
    sql`${sql.join(marks, sql` union all `)} order by name`,
  );

  return JSON.stringify(rows);
}
