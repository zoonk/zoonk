import "server-only";
import { type Filter } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { isTryOver } from "./test-clock";

/** The tries at a test nobody may read yet, for a query that reads answers to leave out. */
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
    where: { assignment: { AND: [where], kind: "test" }, state: "started" },
    with: { assignment: { columns: { dueAt: true } } },
  });

  return works
    .filter((work) => !isTryOver({ closesAt: work.assignment.dueAt, now, work }))
    .map(({ id }) => id);
}
