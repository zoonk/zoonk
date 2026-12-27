import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { MOST_STAGES } from "../places/writing-stages-schema";
import { TOP_LEVEL } from "../writing/writing-points";
import { type TallySlice } from "./count-for-tallies";

const EACH_LEVEL = sql.join(
  Array.from(
    { length: MOST_STAGES },
    (_, index) => sql`(count(*) FILTER (WHERE stood.level = ${index + 1}))::int`,
  ),
  sql`, `,
);

/**
 * Where the students of a grade stand on each point of writing, by the month they wrote: each by their last text of
 * that month, and higher or lower than in their own text before, whenever that was. Only our own points, whose key
 * says they ask for the same. `LATERAL` and `OFFSET 0` for the reason `countForTallies` has.
 */
export async function countPoints(
  db: SchoolsDb,
  { from, gradeKeys, oldestEnd, subjectKey, timeZone }: TallySlice,
): Promise<void> {
  const grades = sql.param(gradeKeys);

  await db.execute(sql`
    DELETE FROM result_tallies
    WHERE subject_key = ${subjectKey} AND grade_key = ANY (${grades}::text[]) AND about = 'point'
      AND month >= ${from}::date`);

  await db.execute(sql`
    INSERT INTO result_tallies (grade_key, subject_key, month, about, about_key, students, levels, up, down)
    SELECT stood.grade_key, ${subjectKey}, stood.month, 'point', stood.key, count(*)::int,
      (ARRAY[${EACH_LEVEL}])[1:max(stood.steps)],
      (count(*) FILTER (WHERE stood.level > stood.before))::int,
      (count(*) FILTER (WHERE stood.level < stood.before))::int
    FROM (
      SELECT read.*,
        lag(read.level) OVER (PARTITION BY read.person_id, read.key ORDER BY read.created_at, read.id) AS before,
        row_number() OVER (
          PARTITION BY read.person_id, read.key, read.month ORDER BY read.created_at DESC, read.id DESC
        ) AS place
      FROM (
        SELECT given.id, given.created_at, point.key, point.steps, own.*
        FROM (
          SELECT given.id, given.created_at, given.content
          FROM school_years year
            JOIN school_classes class ON class.year_id = year.id AND class.grade_keys && ${grades}::text[]
            JOIN class_subjects subject ON subject.class_id = class.id AND subject.subject_key = ${subjectKey}
            JOIN assignments given ON given.class_subject_id = subject.id AND given.kind = 'writing'
          WHERE year.ends_on >= ${oldestEnd}::date
          OFFSET 0
        ) given
          CROSS JOIN LATERAL (
            SELECT row->>'id' AS id, row->>'key' AS key,
              CASE WHEN jsonb_typeof(row->'stages') = 'array' THEN jsonb_array_length(row->'stages')
                ELSE ${TOP_LEVEL} END AS steps
            FROM jsonb_array_elements(given.content->'rubric') row
            WHERE row->>'key' IS NOT NULL
          ) point
          CROSS JOIN LATERAL (
            SELECT DISTINCT ON (work.person_id) work.person_id, enrollment.grade_key, (said->>'level')::int AS level,
              date_trunc('month', work.finished_at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone})::date AS month
            FROM works work
              JOIN enrollments enrollment ON enrollment.id = work.enrollment_id
              CROSS JOIN LATERAL jsonb_array_elements(COALESCE(work.decision->'points', '[]')) said
            WHERE work.assignment_id = given.id AND enrollment.grade_key = ANY (${grades}::text[])
              AND work.finished_at IS NOT NULL AND said->>'id' = point.id AND said->>'level' IS NOT NULL
            ORDER BY work.person_id, work.try DESC
          ) own
      ) read
    ) stood
    WHERE stood.place = 1 AND stood.month >= ${from}::date
    GROUP BY stood.grade_key, stood.month, stood.key`);
}
