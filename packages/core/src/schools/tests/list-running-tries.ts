import "server-only";
import { type Filter, sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { mayReadResults, whereMayReadResults } from "./may-read-results";
import { isTryOver } from "./test-clock";

/** The tries at a test this person may not read yet, for a query that reads answers to leave out. */
export async function listRunningTries({
  db,
  now,
  school: { timeZone },
  teaches,
  where,
}: {
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
  teaches: boolean;
  where: Filter<"assignments">;
}): Promise<string[]> {
  const held = {
    RAW: ({ dueAt, rules }) =>
      sql`NOT ${whereMayReadResults({ dueAt, now, rules, teaches, timeZone })}`,
  } satisfies Filter<"assignments">;

  const works = await db.query.works.findMany({
    columns: { endsAt: true, id: true, place: true, startedAt: true, state: true },
    where: {
      OR: [{ state: "started" }, { assignment: held }],
      assignment: { AND: [where], kind: "test" },
    },
    with: { assignment: { columns: { dueAt: true, kind: true, rules: true } } },
  });

  return works
    .filter(
      ({ assignment: test, ...work }) =>
        !isTryOver({ closesAt: test.dueAt, now, work }) ||
        !mayReadResults({ now, teaches, test, timeZone }),
    )
    .map(({ id }) => id);
}
