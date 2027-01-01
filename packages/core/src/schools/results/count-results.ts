import "server-only";
import { type SQL, sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getTermSpan } from "../marks/term-days";
import { type YearRules } from "../places/year-schema";
import { whereMayReadResults } from "../tests/may-read-results";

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
  return db
    .execute<ResultRow>(sql`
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
    GROUP BY 1, 2, 3, 4`)
    .then(({ rows }) => rows);
}

type YearAsked = { now: Date; timeZone: string; yearId: string };

/** A school's numbers are of more than one class, whoever asks. */
const isOutForAll = ({ given, ...clock }: Pick<YearAsked, "now" | "timeZone"> & { given: SQL }) =>
  whereMayReadResults({
    ...clock,
    dueAt: sql`${given}.due_at`,
    rules: sql`${given}.rules`,
    teaches: false,
  });

/**
 * What a year gave to do, but for a test somebody can still take. `OFFSET 0` has it read first, whatever the
 * planner guesses.
 */
const askedIn = ({ now, timeZone, yearId }: YearAsked) => sql`(
  SELECT given.id, given.class_id, subject.subject_key
  FROM school_classes class
    JOIN assignments given ON given.class_id = class.id
    JOIN class_subjects subject ON subject.id = given.class_subject_id
  WHERE class.year_id = ${yearId}::uuid
    AND ${isOutForAll({ given: sql`given`, now, timeZone })}
  OFFSET 0
) asked`;

/**
 * Questions answered in a term and the one before, the first time each was asked, and how many were right. A big school has a
 * million, so each piece of work is added up where it is, and only then is its student's grade looked up. The
 * planner can't tell how few rows a school's own rules leave: `LATERAL` and `LIMIT 1` keep it from reading
 * every other school's.
 */
export function countAnswers(
  db: SchoolsDb,
  { last, now, term, timeZone, yearId }: YearAsked & { last?: Term; term: Term },
): Promise<ResultRow[]> {
  const span = getTermSpan({ term, timeZone });
  // Without a term before there's nothing between the two, and nothing earlier is read.
  const before = last
    ? getTermSpan({ term: last, timeZone })
    : { after: span.from, from: span.from };

  return db
    .execute<ResultRow>(sql`
    SELECT own.is_now AS "isNow", asked.class_id AS "classId", placed.grade_key AS "gradeKey",
      asked.subject_key AS "subjectKey", sum(own.count)::int AS count,
      array_agg(DISTINCT placed.person_id::text) AS people, sum(own.right_count)::int AS sum
    FROM ${askedIn({ now, timeZone, yearId })}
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
    GROUP BY 1, 2, 3, 4`)
    .then(({ rows }) => rows);
}

/** What a term can be looked at by, before anything is counted. */
export async function hasResults(
  db: SchoolsDb,
  { now, term, timeZone, yearId }: YearAsked & { term: Term },
): Promise<{ answers: boolean; marks: boolean }> {
  const { after, from } = getTermSpan({ term, timeZone });

  const [has] = (
    await db.execute<{ answers: boolean; marks: boolean }>(sql`
    SELECT
      EXISTS (
        SELECT FROM term_results result JOIN school_classes class ON class.id = result.class_id
        WHERE class.year_id = ${yearId}::uuid AND result.term_key = ${term.key}
          AND result.closed_at IS NOT NULL AND result.calculated->>'value' IS NOT NULL
      ) AS marks,
      EXISTS (
        SELECT FROM ${askedIn({ now, timeZone, yearId })}
          CROSS JOIN LATERAL (
            SELECT answer.id FROM work_answers answer
            WHERE answer.assignment_id = asked.id AND answer.round = 1
              AND answer.verdict IN ('right', 'wrong')
              AND answer.answered_at >= ${from}::timestamp AND answer.answered_at < ${after}::timestamp
            LIMIT 1
          ) one
      ) AS answers`)
  ).rows;

  return has ?? { answers: false, marks: false };
}

type Square = YearAsked & { gradeKey: string; subjectKey: string; term: Term };

/** What a grade answered in a subject in a term, the first time each was asked. Each `answer` was `asked` in a class. */
function answeredIn({ gradeKey, now, subjectKey, term, timeZone, yearId }: Square) {
  const { after, from } = getTermSpan({ term, timeZone });

  return sql`FROM school_classes class
      JOIN class_subjects subject ON subject.class_id = class.id AND subject.subject_key = ${subjectKey}
      JOIN assignments asked ON asked.class_subject_id = subject.id
      JOIN work_answers answer ON answer.assignment_id = asked.id
      JOIN works work ON work.id = answer.work_id
      JOIN enrollments enrollment ON enrollment.id = work.enrollment_id
    WHERE class.year_id = ${yearId}::uuid AND enrollment.grade_key = ${gradeKey}
      AND ${isOutForAll({ given: sql`asked`, now, timeZone })}
      AND answer.round = 1 AND answer.verdict IN ('right', 'wrong')
      AND answer.answered_at >= ${from}::timestamp AND answer.answered_at < ${after}::timestamp`;
}

const RIGHT = sql`(count(*) FILTER (WHERE answer.verdict = 'right'))::int`;

export type SkillRow = { count: number; right: number; skillId: string; students: number };

/** The skills of one square: what a grade answered in a subject this term. */
export function countSkills(db: SchoolsDb, square: Square): Promise<SkillRow[]> {
  return db
    .execute<SkillRow>(sql`
    SELECT answer.skill_id AS "skillId", count(*)::int AS count,
      count(DISTINCT answer.person_id)::int AS students,
      ${RIGHT} AS "right"
    ${answeredIn(square)} AND answer.skill_id IS NOT NULL
    GROUP BY 1`)
    .then(({ rows }) => rows);
}

export type StudentRow = {
  classId: string;
  count: number;
  personId: string;
  right: number;
  skillId: string;
};

/** The same by student and the class that was asked. It names people, so no test still going is in it. */
export function countStudentsOfSkills(
  db: SchoolsDb,
  { running, skillIds, ...square }: Square & { running: string[]; skillIds: readonly string[] },
): Promise<StudentRow[]> {
  return db
    .execute<StudentRow>(sql`
    SELECT answer.person_id AS "personId", asked.class_id AS "classId", answer.skill_id AS "skillId",
      count(*)::int AS count, ${RIGHT} AS "right"
    ${answeredIn(square)} AND answer.skill_id = ANY(${sql.param([...skillIds])}::uuid[])
      AND work.id <> ALL(${sql.param(running)}::uuid[])
    GROUP BY 1, 2, 3`)
    .then(({ rows }) => rows);
}
