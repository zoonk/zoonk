import { queryRows, sql } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";

const QUERIES_EACH = 15;

function sleepingQueries() {
  return Promise.all(
    Array.from({ length: QUERIES_EACH }, () =>
      queryRows(sql`SELECT pg_sleep(0.05)::text AS slept`, { slept: "pg/text@1" }),
    ),
  );
}

describe(countDatabaseStatements, () => {
  it("counts queries that waited for a pooled connection toward their own caller", async () => {
    const [first, second] = await Promise.all([
      countDatabaseStatements(sleepingQueries),
      countDatabaseStatements(sleepingQueries),
    ]);

    expect([first.statements, second.statements]).toStrictEqual([QUERIES_EACH, QUERIES_EACH]);
  });
});
