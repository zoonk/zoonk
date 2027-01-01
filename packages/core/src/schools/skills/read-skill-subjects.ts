import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SkillStanding } from "./read-skill-levels";

export type PlacedStanding = SkillStanding & { subjectKey: string };

/**
 * The same standings, each in the subject that asked last, for what was asked this year: in the class they're in or one
 * they came from.
 */
export async function placeInSubjects({
  db,
  standings,
  yearId,
}: {
  db: SchoolsDb;
  standings: readonly SkillStanding[];
  yearId: string;
}): Promise<PlacedStanding[]> {
  const newest = standings.flatMap(({ answerIds }) => answerIds.slice(0, 1));

  if (newest.length === 0) {
    return [];
  }

  const { rows } = await db.execute<{ id: string; subjectKey: string }>(sql`
    SELECT answer.id, subject.subject_key AS "subjectKey"
    FROM work_answers answer
      JOIN assignments given ON given.id = answer.assignment_id
      JOIN class_subjects subject ON subject.id = given.class_subject_id
      JOIN school_classes class ON class.id = subject.class_id
    WHERE answer.id = ANY(${sql.param(newest)}::uuid[]) AND class.year_id = ${yearId}::uuid`);

  const subjectOf = new Map(rows.map(({ id, subjectKey }) => [id, subjectKey]));

  return standings.flatMap((standing) => {
    const subjectKey = subjectOf.get(standing.answerIds[0] ?? "");
    return subjectKey === undefined ? [] : [{ ...standing, subjectKey }];
  });
}
