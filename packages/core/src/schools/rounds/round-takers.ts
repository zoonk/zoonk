import "server-only";
import { sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { satElsewhere } from "./sat-elsewhere";

/**
 * Whom each class's copy of a test is for, by copy: the students of its grade who didn't sit it in another class,
 * and whoever already answered this one, whatever grade they're in since. Anything else given isn't in here.
 */
export async function listRoundTakers(
  db: Pick<SchoolsDb, "execute">,
  assignmentIds: readonly string[],
): Promise<Map<string, Set<string>>> {
  if (assignmentIds.length === 0) {
    return new Map();
  }

  const { assignments, enrollments } = tables;

  const rows = (
    await db.execute<{ enrollmentIds: string[]; id: string }>(sql`
    SELECT ${assignments.id} AS id, COALESCE(array_agg(${enrollments.id}::text)
      FILTER (WHERE ${enrollments.id} IS NOT NULL), '{}') AS "enrollmentIds"
    FROM ${assignments} LEFT JOIN ${enrollments} ON ${enrollments.classId} = ${assignments.classId}
      AND (
        (${enrollments.gradeKey} = ${assignments.gradeKey}
          AND NOT ${satElsewhere({ asked: assignments, personId: enrollments.personId })})
        OR EXISTS (SELECT 1 FROM works own
          WHERE own.assignment_id = ${assignments.id} AND own.enrollment_id = ${enrollments.id})
      )
    WHERE ${assignments.id} = ANY(${sql.param([...assignmentIds])}::uuid[])
      AND ${assignments.roundTestId} IS NOT NULL
    GROUP BY 1`)
  ).rows;

  return new Map(rows.map(({ enrollmentIds, id }) => [id, new Set(enrollmentIds)]));
}
