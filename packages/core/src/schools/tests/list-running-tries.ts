import "server-only";
import { type Filter, sql, type tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { keepsResults } from "./keeps-results";
import { isTryOver } from "./test-clock";

/** Both moments are written the same way, so the later one reads as greater. */
function isRoundOn({ rules }: Pick<typeof tables.assignments, "rules">, now: Date) {
  return sql`${rules} #>> '{round,endsAt}' > ${now.toISOString()}::text`;
}

/**
 * The tries at a test nobody may read yet, for a query that reads answers to leave out: those still going, and
 * every one of a test that keeps its results until its last day ends.
 */
export async function listRunningTries({
  db,
  now,
  where,
}: {
  db: SchoolsDb;
  now: Date;
  where: Filter<"assignments">;
}): Promise<string[]> {
  const works = await db.query.works.findMany({
    columns: { endsAt: true, id: true, place: true, startedAt: true, state: true },
    where: {
      OR: [
        { state: "started" },
        { assignment: { OR: [{ dueAt: { gt: now } }, { RAW: (row) => isRoundOn(row, now) }] } },
      ],
      assignment: { AND: [where], kind: "test" },
    },
    with: { assignment: { columns: { dueAt: true, kind: true, rules: true } } },
  });

  return works
    .filter(
      (work) =>
        keepsResults(work.assignment, now) ||
        !isTryOver({ closesAt: work.assignment.dueAt, now, work }),
    )
    .map(({ id }) => id);
}
