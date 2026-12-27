import "server-only";
import { type Filter, sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { keepsResults } from "./keeps-results";
import { isOpenToAll, mayReadResults } from "./may-read-results";
import { isTryOver } from "./test-clock";
import { readTestRules } from "./test-rules";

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
    RAW: ({ rules }) => sql`NOT ${isOpenToAll({ now, rules, timeZone })}`,
  } satisfies Filter<"assignments">;

  const works = await db.query.works.findMany({
    columns: { endsAt: true, id: true, place: true, startedAt: true, state: true },
    where: {
      OR: [
        { state: "started" },
        { assignment: { dueAt: { gt: now } } },
        ...(teaches ? [] : [{ assignment: held }]),
      ],
      assignment: { AND: [where], kind: "test" },
    },
    with: { assignment: { columns: { dueAt: true, kind: true, rules: true } } },
  });

  return works
    .filter(
      ({ assignment, ...work }) =>
        keepsResults(assignment, now) ||
        !isTryOver({ closesAt: assignment.dueAt, now, work }) ||
        !mayReadResults({ now, rules: readTestRules(assignment.rules), teaches, timeZone }),
    )
    .map(({ id }) => id);
}
