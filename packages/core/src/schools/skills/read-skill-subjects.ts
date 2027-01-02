import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SkillStanding, readSkillLevels } from "./read-skill-levels";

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

  // A class answers few pieces of work many times over, so each piece's subject is looked up once.
  const { rows } = await db.execute<{ id: string; subjectKey: string }>(sql`
    WITH answer AS MATERIALIZED (
      SELECT id, assignment_id FROM work_answers WHERE id = ANY(${sql.param(newest)}::uuid[])
    ), given AS MATERIALIZED (
      SELECT asked.assignment_id, subject.subject_key
      FROM (SELECT DISTINCT assignment_id FROM answer) asked
        CROSS JOIN LATERAL (
          SELECT class_subject_id FROM assignments WHERE id = asked.assignment_id LIMIT 1
        ) work
        CROSS JOIN LATERAL (
          SELECT subject_key, class_id FROM class_subjects WHERE id = work.class_subject_id LIMIT 1
        ) subject
        CROSS JOIN LATERAL (
          SELECT 1 FROM school_classes
          WHERE id = subject.class_id AND year_id = ${yearId}::uuid LIMIT 1
        ) class
    )
    SELECT answer.id, given.subject_key AS "subjectKey"
    FROM answer JOIN given ON given.assignment_id = answer.assignment_id`);

  const subjectOf = new Map(rows.map(({ id, subjectKey }) => [id, subjectKey]));

  return standings.flatMap((standing) => {
    const subjectKey = subjectOf.get(standing.answerIds[0] ?? "");
    return subjectKey === undefined ? [] : [{ ...standing, subjectKey }];
  });
}

/**
 * Where students stand on what these subjects of a class asked them last. A skill may be in two subjects, and whoever
 * teaches one reads nothing of what the other asked.
 */
export async function readLevelsInSubjects({
  classSubjectIds,
  ...asked
}: Parameters<typeof readSkillLevels>[0] & { classSubjectIds: readonly string[] }): Promise<
  PlacedStanding[]
> {
  const { db } = asked;

  const subjects = await db.query.classSubjects.findMany({
    columns: { subjectKey: true },
    where: { id: { in: [...classSubjectIds] } },
    with: { schoolClass: { columns: { yearId: true } } },
  });

  const [first] = subjects;

  if (!first) {
    return [];
  }

  const { yearId } = first.schoolClass;
  const placed = await placeInSubjects({ db, standings: await readSkillLevels(asked), yearId });
  return placed.filter((one) => subjects.some(({ subjectKey }) => subjectKey === one.subjectKey));
}
