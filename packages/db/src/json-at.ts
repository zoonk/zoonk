import { type AnyColumn, type SQL, sql } from "drizzle-orm";

function toJson(expected: unknown): SQL {
  return sql`${JSON.stringify(expected)}::jsonb`;
}

/**
 * Conditions on a value inside a JSON column. A key that isn't there is neither equal nor unequal to
 * a value, so `ne` leaves its rows out; `isNull` finds them.
 */
export function jsonAt(column: AnyColumn, path: readonly string[] = []) {
  const value: SQL = sql`${column} #> ${sql.param([...path])}::text[]`;

  return {
    contains: (items: readonly unknown[]): SQL =>
      sql`(${value} @> ${toJson(items)} and jsonb_typeof(${value}) = 'array')`,
    eq: (expected: unknown): SQL => sql`(${value}) = ${toJson(expected)}`,
    isNotNull: (): SQL => sql`(${value}) <> 'null'::jsonb`,
    isNull: (): SQL => sql`coalesce(${value}, 'null'::jsonb) = 'null'::jsonb`,
    ne: (expected: unknown): SQL => sql`(${value}) <> ${toJson(expected)}`,
  };
}
