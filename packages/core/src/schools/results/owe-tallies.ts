import "server-only";
import { sql } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { type ReadsOf } from "../access/in-schools";
import { oweSchoolWorks } from "../due/school-due";

const MINUTES_TOGETHER = 10;

/**
 * Owed in the change that moved a right or wrong answer, by the class's subject, and counted ten minutes later,
 * so a class that answers together is counted once.
 *
 * Whoever counts takes the row out before reading the answers. The lock makes them wait for this change to be
 * saved, or an answer sent meanwhile would be in nobody's count. One owed just now isn't taken for ten minutes.
 */
export async function oweTallies(
  db: ReadsOf<"assignments">,
  { assignmentIds }: { assignmentIds: readonly string[] },
): Promise<void> {
  if (assignmentIds.length === 0) {
    return;
  }

  const { rows } = await db.execute<{ id: string; isOwed: boolean }>(sql`
    SELECT changed.id, owed.id IS NOT NULL AS "isOwed"
    FROM (
      SELECT DISTINCT class_subject_id AS id FROM assignments
      WHERE id = ANY(${sql.param([...new Set(assignmentIds)])}::uuid[])
    ) changed
      LEFT JOIN LATERAL (
        SELECT due.id FROM school_dues due
        WHERE due.kind = 'tallyResults' AND due.row_id = changed.id
        FOR KEY SHARE
      ) owed ON TRUE`);

  await oweSchoolWorks(db, {
    dueAt: new Date(Date.now() + MINUTES_TOGETHER * MS_PER_MINUTE),
    kind: "tallyResults",
    rowIds: rows.flatMap(({ id, isOwed }) => (isOwed ? [] : [id])),
  });
}
