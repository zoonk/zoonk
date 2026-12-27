import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { whereIsOut } from "../tests/may-read-results";

/** Some grades of a school in one subject, from the first month of a year on, and every test for many classes they had. */
export type TallySlice = {
  /** The first day of a month. */
  from: string;
  gradeKeys: string[];
  /** The oldest day a year may have ended on and still have answers in `from`. */
  oldestEnd: string;
  subjectKey: string;
  timeZone: string;
};

/**
 * Rows of `result_tallies` made again: the whole and each skill by month, and for a test many classes took, each
 * question too, in the grade it was given to. The first time each was asked, as a school's own Results counts them,
 * but in no month what such a test asked. A question whose wrong key waits for a person (`found`) is counted nowhere
 * until they decide, and a class's own test over several days not before it closes.
 *
 * The planner can't tell how few rows a school's own rules leave: `LATERAL` and `OFFSET 0` keep it from reading
 * every other school's.
 */
export async function countForTallies(
  db: SchoolsDb,
  { from, gradeKeys, now, oldestEnd, subjectKey, timeZone }: TallySlice & { now: Date },
): Promise<void> {
  const grades = sql.param(gradeKeys);

  const asked = sql`(
    SELECT given.id, given.round_test_id, given.grade_key, ARRAY(
        SELECT jsonb_path_query(given.rules, '$.found[*].questionId') #>> '{}'
      ) AS found
    FROM school_years year
      JOIN school_classes class ON class.year_id = year.id AND class.grade_keys && ${grades}::text[]
      JOIN class_subjects subject ON subject.class_id = class.id AND subject.subject_key = ${subjectKey}
      JOIN assignments given ON given.class_subject_id = subject.id
    WHERE year.ends_on >= ${oldestEnd}::date
      AND (given.round_test_id IS NOT NULL OR ${whereIsOut({ dueAt: sql`given.due_at`, now, rules: sql`given.rules` })})
    OFFSET 0
  )`;

  await db.execute(sql`
    DELETE FROM result_tallies
    WHERE subject_key = ${subjectKey} AND grade_key = ANY (${grades}::text[])
      AND about IN ('whole', 'skill', 'question')
      AND (month >= ${from}::date OR round_test_id IN (SELECT round_test_id FROM ${asked} asked))`);

  await db.execute(sql`
    INSERT INTO result_tallies (grade_key, subject_key, month, round_test_id, about, about_key, students, asked, "right")
    SELECT placed.grade_key, ${subjectKey}, own.month, asked.round_test_id,
      (CASE WHEN GROUPING(own.skill_id) = 0 THEN 'skill' WHEN GROUPING(own.question_key) = 0 THEN 'question' ELSE 'whole' END)::"ResultTallyAbout",
      COALESCE(own.skill_id::text, own.question_key, ''),
      count(DISTINCT placed.person_id)::int, count(*)::int, (count(*) FILTER (WHERE own.is_right))::int
    FROM ${asked} asked
      CROSS JOIN LATERAL (
        SELECT work.id, work.person_id, COALESCE(asked.grade_key, enrollment.grade_key) AS grade_key
        FROM works work JOIN enrollments enrollment ON enrollment.id = work.enrollment_id
        WHERE work.assignment_id = asked.id
          AND COALESCE(asked.grade_key, enrollment.grade_key) = ANY (${grades}::text[])
        OFFSET 0
      ) placed
      CROSS JOIN LATERAL (
        SELECT answer.skill_id, answer.verdict = 'right' AS is_right,
          CASE WHEN asked.round_test_id IS NOT NULL THEN answer.question_key END AS question_key,
          CASE WHEN asked.round_test_id IS NULL
            THEN date_trunc('month', answer.answered_at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone})::date END AS month
        FROM work_answers answer
        WHERE answer.work_id = placed.id AND answer.round = 1 AND answer.verdict IN ('right', 'wrong')
          AND answer.question_key <> ALL (asked.found)
      ) own
    WHERE own.month >= ${from}::date OR own.month IS NULL
    GROUP BY placed.grade_key, own.month, asked.round_test_id, GROUPING SETS ((), (own.skill_id), (own.question_key))
    HAVING (GROUPING(own.skill_id) = 1 OR own.skill_id IS NOT NULL)
      AND (GROUPING(own.question_key) = 1 OR own.question_key IS NOT NULL)`);
}
