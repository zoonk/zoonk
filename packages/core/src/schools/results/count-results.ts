import "server-only";
import { sql } from "@zoonk/db";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { toDate } from "../day/day-date";
import { type YearRules } from "../places/year-schema";

/** One class in one subject and grade: `sum` over `count` is its average. */
export type ResultRow = {
  classId: string;
  count: number;
  gradeKey: string;
  /** False for the term before. */
  isNow: boolean;
  /** Who it's from, to count a student who changed class once. They never leave the server. */
  people: string[];
  subjectKey: string;
  sum: number;
};

type Term = YearRules["terms"][number];

/** Marks once a teacher closed them, each student's as the report card says it, in the grade it was earned in. */
export function countMarks(
  db: SchoolsDb,
  { last, term, yearId }: { last?: Term; term: Term; yearId: string },
): Promise<ResultRow[]> {
  return db.$queryRaw<ResultRow[]>`
    SELECT result.term_key = ${term.key} AS "isNow", result.class_id AS "classId",
      result.calculated->>'gradeKey' AS "gradeKey", subject.subject_key AS "subjectKey",
      count(*)::int AS count, array_agg(DISTINCT enrollment.person_id::text) AS people,
      sum((result.calculated->>'value')::float) AS sum
    FROM term_results result
      JOIN enrollments enrollment ON enrollment.id = result.enrollment_id
      JOIN class_subjects subject ON subject.id = result.class_subject_id
      JOIN school_classes class ON class.id = result.class_id
    WHERE class.year_id = ${yearId}::uuid AND result.term_key IN (${term.key}, ${last?.key ?? term.key})
      AND result.closed_at IS NOT NULL AND result.calculated->>'value' IS NOT NULL
    GROUP BY 1, 2, 3, 4`;
}

/** What a year gave to do. `OFFSET 0` has it read first, whatever the planner guesses. */
const askedIn = (yearId: string) => sql`(
  SELECT given.id, given.class_id, subject.subject_key
  FROM school_classes class
    JOIN assignments given ON given.class_id = class.id
    JOIN class_subjects subject ON subject.id = given.class_subject_id
  WHERE class.year_id = ${yearId}::uuid
  OFFSET 0
) asked`;

const toSpan = (term: Term) => ({
  after: toDate(addIsoDays({ day: term.ends, days: 1 })),
  from: toDate(term.starts),
});

/**
 * Questions answered in a term and the one before, the first time each was asked, and how many were right. A big school has a
 * million, so each piece of work is added up where it is, and only then is its student's grade looked up. The
 * planner can't tell how few rows a school's own rules leave: `LATERAL` and `LIMIT 1` keep it from reading
 * every other school's.
 */
export function countAnswers(
  db: SchoolsDb,
  { last, term, yearId }: { last?: Term; term: Term; yearId: string },
): Promise<ResultRow[]> {
  const span = toSpan(term);
  // Without a term before there's nothing between the two, and nothing earlier is read.
  const before = last ? toSpan(last) : { after: span.from, from: span.from };

  return db.$queryRaw<ResultRow[]>`
    SELECT own.is_now AS "isNow", asked.class_id AS "classId", placed.grade_key AS "gradeKey",
      asked.subject_key AS "subjectKey", sum(own.count)::int AS count,
      array_agg(DISTINCT placed.person_id::text) AS people, sum(own.right_count)::int AS sum
    FROM ${askedIn(yearId)}
      CROSS JOIN LATERAL (
        SELECT answer.work_id, answer.answered_at >= ${span.from}::timestamp AS is_now,
          count(*) AS count, count(*) FILTER (WHERE answer.verdict = 'right') AS right_count
        FROM work_answers answer
        WHERE answer.assignment_id = asked.id AND answer.round = 1
          AND answer.verdict IN ('right', 'wrong')
          AND answer.answered_at >= ${before.from}::timestamp
          AND answer.answered_at < ${span.after}::timestamp
          AND (answer.answered_at < ${before.after}::timestamp OR answer.answered_at >= ${span.from}::timestamp)
        GROUP BY 1, 2
      ) own
      CROSS JOIN LATERAL (
        SELECT enrollment.grade_key, work.person_id
        FROM works work JOIN enrollments enrollment ON enrollment.id = work.enrollment_id
        WHERE work.id = own.work_id
        LIMIT 1
      ) placed
    GROUP BY 1, 2, 3, 4`;
}

/** What a term can be looked at by, before anything is counted. */
export async function hasResults(
  db: SchoolsDb,
  { term, yearId }: { term: Term; yearId: string },
): Promise<{ answers: boolean; marks: boolean }> {
  const { after, from } = toSpan(term);

  const [has] = await db.$queryRaw<{ answers: boolean; marks: boolean }[]>`
    SELECT
      EXISTS (
        SELECT FROM term_results result JOIN school_classes class ON class.id = result.class_id
        WHERE class.year_id = ${yearId}::uuid AND result.term_key = ${term.key}
          AND result.closed_at IS NOT NULL AND result.calculated->>'value' IS NOT NULL
      ) AS marks,
      EXISTS (
        SELECT FROM ${askedIn(yearId)}
          CROSS JOIN LATERAL (
            SELECT answer.id FROM work_answers answer
            WHERE answer.assignment_id = asked.id AND answer.round = 1
              AND answer.verdict IN ('right', 'wrong')
              AND answer.answered_at >= ${from}::timestamp AND answer.answered_at < ${after}::timestamp
            LIMIT 1
          ) one
      ) AS answers`;

  return has ?? { answers: false, marks: false };
}

export type SkillRow = { count: number; right: number; skillId: string; students: number };

/** The skills of one square: what a grade answered in a subject this term. */
export function countSkills(
  db: SchoolsDb,
  {
    gradeKey,
    subjectKey,
    term,
    yearId,
  }: { gradeKey: string; subjectKey: string; term: Term; yearId: string },
): Promise<SkillRow[]> {
  return db.$queryRaw<SkillRow[]>`
    SELECT answer.skill_id AS "skillId", count(*)::int AS count,
      count(DISTINCT answer.person_id)::int AS students,
      (count(*) FILTER (WHERE answer.verdict = 'right'))::int AS "right"
    FROM school_classes class
      JOIN class_subjects subject ON subject.class_id = class.id AND subject.subject_key = ${subjectKey}
      JOIN assignments asked ON asked.class_subject_id = subject.id
      JOIN work_answers answer ON answer.assignment_id = asked.id
      JOIN works work ON work.id = answer.work_id
      JOIN enrollments enrollment ON enrollment.id = work.enrollment_id
    WHERE class.year_id = ${yearId}::uuid AND enrollment.grade_key = ${gradeKey}
      AND answer.round = 1 AND answer.verdict IN ('right', 'wrong') AND answer.skill_id IS NOT NULL
      AND answer.answered_at >= ${toDate(term.starts)}::timestamp
      AND answer.answered_at < ${toDate(addIsoDays({ day: term.ends, days: 1 }))}::timestamp
    GROUP BY 1`;
}
