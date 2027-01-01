import "server-only";
import { type Filter, type SQL, sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { isTryOver } from "../tests/test-clock";

/** Tries at a test whose time ran out with nobody there to hand them in, which their row still has as begun. */
export async function listRunOut({
  db,
  now,
  where,
}: {
  db: SchoolsDb;
  now: Date;
  where: Filter<"assignments">;
}): Promise<string[]> {
  const begun = await db.query.works.findMany({
    columns: { endsAt: true, id: true, place: true, startedAt: true, state: true },
    where: { assignment: { AND: [where], kind: "test" }, endsAt: { lt: now }, state: "started" },
    with: { assignment: { columns: { dueAt: true } } },
  });

  return begun
    .filter(({ assignment: { dueAt }, ...work }) => isTryOver({ closesAt: dueAt, now, work }))
    .map(({ id }) => id);
}

/**
 * Whether a try is something a student did, for a query that counts them as `work`: finished or handed in, and not
 * while its teacher asked for it again. `runOut` comes from `listRunOut`.
 */
export function whereDone(runOut: readonly string[]): SQL {
  return sql`((work.state <> 'started' OR work.id = ANY (${sql.param([...runOut])}::uuid[]))
    AND NOT COALESCE((work.decision->>'again')::boolean, FALSE))`;
}
