import "server-only";
import { type Filter, type SQL, sql, type tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { isTryOver } from "../tests/test-clock";

/**
 * What a class was given, or its students did, as their work. Words of a language somebody went over by themselves
 * aren't, and how a young child writes is a check.
 */
export const IS_WORK = {
  NOT: {
    OR: [{ kind: "writing" }, { kind: "lesson", lessonId: { isNull: true } }],
    givenById: { isNull: true },
  },
} satisfies Filter<"assignments">;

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

/**
 * When a student ended a piece of work in any of their places in its class, for a query that picks or sorts assignments
 * by it. Null while `findWorkState` would say they haven't: of a test only the latest try counts, and of anything else
 * the one they ended last stands while they have another go by themselves. `runOut` comes from `listRunOut`.
 */
export function whenDone({
  assignment: { id, kind },
  enrollmentIds,
  runOut,
}: {
  assignment: Pick<typeof tables.assignments, "id" | "kind">;
  enrollmentIds: readonly string[];
  runOut: readonly string[];
}): SQL<Date | null> {
  const own = sql`work.assignment_id = ${id}
    AND work.enrollment_id = ANY (${sql.param([...enrollmentIds])}::uuid[])`;

  return sql`(
    SELECT COALESCE(ended.finished_at, ended.updated_at, latest.finished_at, latest.updated_at)
    FROM (SELECT * FROM works work WHERE ${own} ORDER BY try DESC LIMIT 1) latest
      LEFT JOIN (
        SELECT * FROM works work WHERE ${own} AND state <> 'started' ORDER BY try DESC LIMIT 1
      ) ended ON ${kind} <> 'test' AND NOT COALESCE((ended.decision->>'again')::boolean, FALSE)
    WHERE ended.id IS NOT NULL OR CASE WHEN ${kind} = 'test'
      THEN latest.state <> 'started' OR latest.id = ANY (${sql.param([...runOut])}::uuid[])
      ELSE latest.state = 'handedIn' OR EXISTS (
        SELECT FROM works work JOIN work_answers answer ON answer.work_id = work.id
        WHERE ${own} AND answer.verdict = 'waiting'
      ) END
  )`;
}
