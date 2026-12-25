import { sql, type tables } from "@zoonk/db";

/** Rows of a word spelled like one of these texts, whatever the case of its letters. */
export function spelledInAnyCase(texts: readonly string[]) {
  return {
    RAW: (row: typeof tables.words) =>
      sql`lower(${row.word}) = ANY(ARRAY(SELECT lower(given) FROM unnest(${sql.param([...texts])}::text[]) AS given))`,
  };
}
