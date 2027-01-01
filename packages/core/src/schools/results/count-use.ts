import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { isTryOver } from "../tests/test-clock";
import { type TallySlice } from "./count-for-tallies";

type Asked = TallySlice & { now: Date };

/** The classes these grades have in a subject, with the days of their year. */
const classesOf = ({ gradeKeys, oldestEnd, subjectKey }: TallySlice) => sql`(
  SELECT class.id AS class_id, subject.id AS subject_id, year.starts_on, year.ends_on
  FROM school_years year
    JOIN school_classes class ON class.year_id = year.id AND class.grade_keys && ${sql.param(gradeKeys)}::text[]
    JOIN class_subjects subject ON subject.class_id = class.id AND subject.subject_key = ${subjectKey}
  WHERE year.ends_on >= ${oldestEnd}::date
  OFFSET 0
)`;

/** Tests whose time ran out with nobody there to hand them in, which their row still has as begun. */
async function listRunOut(db: SchoolsDb, asked: Asked): Promise<string[]> {
  const { gradeKeys, now, oldestEnd, subjectKey } = asked;

  const begun = await db.query.works.findMany({
    columns: { endsAt: true, id: true, place: true, startedAt: true, state: true },
    where: {
      assignment: {
        classSubject: {
          schoolClass: {
            gradeKeys: { arrayOverlaps: gradeKeys },
            year: { endsOn: { gte: new Date(oldestEnd) } },
          },
          subjectKey,
        },
        kind: "test",
      },
      endsAt: { lt: now },
      state: "started",
    },
    with: { assignment: { columns: { dueAt: true } } },
  });

  return begun
    .filter(({ assignment: { dueAt }, ...work }) => isTryOver({ closesAt: dueAt, now, work }))
    .map(({ id }) => id);
}

/**
 * By class, grade and month of a subject: each student who was there, and how many pieces of work they finished or
 * handed in. One counts once in a month however often it was done, and not while its teacher asked for it again.
 * How a young child writes is a check and not their work, so it isn't here.
 *
 * `LATERAL` and `OFFSET 0` for the reason `countForTallies` has.
 */
export async function useOf(db: SchoolsDb, asked: Asked) {
  const { from, gradeKeys, now, timeZone } = asked;
  const grades = sql.param(gradeKeys);
  const runOut = sql.param(await listRunOut(db, asked));
  const today = sql`(${now}::timestamp AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone})::date`;

  return sql`(
    WITH class AS MATERIALIZED (SELECT * FROM ${classesOf(asked)} found),
    there AS (
      SELECT DISTINCT class.class_id, enrollment.grade_key, enrollment.person_id, month.first::date AS month
      FROM class
        CROSS JOIN LATERAL generate_series(
          GREATEST(${from}::date, date_trunc('month', class.starts_on)::date),
          LEAST(${today}, class.ends_on), interval '1 month'
        ) month (first)
        JOIN enrollments enrollment ON enrollment.class_id = class.class_id
          AND enrollment.grade_key = ANY (${grades}::text[])
          AND enrollment.starts_on <= LEAST(${today}, (month.first + interval '1 month - 1 day')::date)
          AND (enrollment.ends_on IS NULL OR enrollment.ends_on >= month.first)
    ),
    did AS (
      SELECT class.class_id, own.grade_key, own.person_id, own.month, count(*)::int AS done
      FROM class
        CROSS JOIN LATERAL (
          SELECT given.id FROM assignments given
          WHERE given.class_subject_id = class.subject_id
            AND (given.given_by_id IS NOT NULL OR given.kind <> 'writing')
          OFFSET 0
        ) given
        CROSS JOIN LATERAL (
          SELECT DISTINCT enrollment.grade_key, work.person_id, date_trunc('month',
              COALESCE(work.finished_at, work.ends_at, work.started_at) AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}
            )::date AS month
          FROM works work JOIN enrollments enrollment ON enrollment.id = work.enrollment_id
          WHERE work.assignment_id = given.id
            AND (work.state <> 'started' OR work.id = ANY (${runOut}::uuid[]))
            AND NOT COALESCE((work.decision->>'again')::boolean, FALSE)
        ) own
      GROUP BY 1, 2, 3, 4
    )
    SELECT there.*, COALESCE(did.done, 0) AS done
    FROM there LEFT JOIN did USING (class_id, grade_key, person_id, month)
  )`;
}

/** The rows of `result_tallies` that say how much a grade did, which is all a town knows of it. */
export async function countUse(db: SchoolsDb, asked: Asked): Promise<void> {
  const { from, gradeKeys, subjectKey } = asked;

  await db.execute(sql`
    DELETE FROM result_tallies
    WHERE subject_key = ${subjectKey} AND grade_key = ANY (${sql.param(gradeKeys)}::text[])
      AND about = 'use' AND month >= ${from}::date`);

  await db.execute(sql`
    INSERT INTO result_tallies (grade_key, subject_key, month, about, students, enrolled, done)
    SELECT grade_key, ${subjectKey}, month, 'use', count(DISTINCT person_id) FILTER (WHERE done > 0)::int,
      count(DISTINCT person_id)::int, sum(done)::int
    FROM ${await useOf(db, asked)} use
    GROUP BY grade_key, month`);
}
