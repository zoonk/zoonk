import { foundRow, sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getTermSpan } from "../marks/term-days";
import { type YearRules } from "../places/year-schema";
import { type ResultRow } from "../results/count-results";
import { readResultsYear, toShareOf } from "../results/see-results";
import { whereMayReadResults } from "../tests/may-read-results";

type Term = YearRules["terms"][number];
type Row = Pick<ResultRow, "count" | "gradeKey" | "people" | "sum">;

/** Grades once they're closed, as Results counts them: in the grade each was earned in. */
function countGrades(db: SchoolsDb, { subjectId, term }: { subjectId: string; term: Term }) {
  return db
    .execute<Row>(sql`
    SELECT result.calculated->>'gradeKey' AS "gradeKey", count(*)::int AS count,
      array_agg(DISTINCT enrollment.person_id::text) AS people,
      sum((result.calculated->>'value')::float) AS sum
    FROM term_results result JOIN enrollments enrollment ON enrollment.id = result.enrollment_id
    WHERE result.class_subject_id = ${subjectId}::uuid AND result.term_key = ${term.key}
      AND result.closed_at IS NOT NULL AND result.calculated->>'value' IS NOT NULL
    GROUP BY 1`)
    .then(({ rows }) => rows);
}

/** The first time each question was asked, as Results counts them. */
function countQuestions(
  db: SchoolsDb,
  {
    now,
    subjectId,
    teaches,
    term,
    timeZone,
  }: { now: Date; subjectId: string; teaches: boolean; term: Term; timeZone: string },
) {
  const { after, from } = getTermSpan({ term, timeZone });

  return db
    .execute<Row>(sql`
    SELECT enrollment.grade_key AS "gradeKey", count(*)::int AS count,
      array_agg(DISTINCT work.person_id::text) AS people,
      (count(*) FILTER (WHERE answer.verdict = 'right'))::int AS sum
    FROM assignments given
      JOIN work_answers answer ON answer.assignment_id = given.id
      JOIN works work ON work.id = answer.work_id
      JOIN enrollments enrollment ON enrollment.id = work.enrollment_id
    WHERE given.class_subject_id = ${subjectId}::uuid AND answer.round = 1
      AND answer.verdict IN ('right', 'wrong')
      AND answer.answered_at >= ${from}::timestamp
      AND answer.answered_at < ${after}::timestamp
      AND ${whereMayReadResults({ dueAt: sql`given.due_at`, now, rules: sql`given.rules`, teaches, timeZone })}
    GROUP BY 1`)
    .then(({ rows }) => rows);
}

const partSchema = z.object({
  before: z.number().nullable(),
  gradeKey: z.string(),
  share: z.number().nullable(),
  students: z.int(),
});

/** How one class is doing in one subject, for whoever teaches it and has no page of the whole school's. */
export const seeOwnResults = defineSchoolRead({
  area: "marks",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    measure: z.enum(["answers", "marks"]),
    termKey: z.string().nullable(),
  }),
  name: "seeOwnResults",
  output: z.object({ parts: z.array(partSchema), termKey: z.string().nullable() }),
  run: async ({ db, now, school, teaches }, { classSubjectId, measure, termKey }) => {
    const year = await readResultsYear({ db, now, school });
    const term = year?.terms.find(({ key }) => key === termKey) ?? year?.terms.at(-1);

    if (!year || !term) {
      return { parts: [], termKey: null };
    }

    const { classId, subjectKey } = foundRow(
      await db.query.classSubjects.findFirst({ where: { id: classSubjectId } }),
    );

    const count = measure === "marks" ? countGrades : countQuestions;
    const last = year.terms[year.terms.indexOf(term) - 1];
    const asked = { now, subjectId: classSubjectId, teaches, timeZone: school.timeZone };
    const current = await count(db, { ...asked, term });
    const before = last ? await count(db, { ...asked, term: last }) : [];

    const share = (rows: readonly Row[], gradeKey: string) =>
      toShareOf({
        measure,
        rows: rows
          .filter((row) => row.gradeKey === gradeKey)
          .map((row) => ({ ...row, classId, isNow: true, subjectKey })),
        rules: year.rules,
      });

    return {
      parts: current.map(({ gradeKey, people }) => ({
        before: share(before, gradeKey),
        gradeKey,
        share: share(current, gradeKey),
        students: people.length,
      })),
      termKey: term.key,
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
