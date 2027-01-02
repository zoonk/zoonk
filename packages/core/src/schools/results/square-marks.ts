import "server-only";
import { sql } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { byClassAndName } from "../classes/class-order";
import { getFullName, getInitials } from "../day/shown-name";
import { scaleSchema } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { getPassMark, isMarked, passes, toShare } from "../places/scale-values";
import { type OpenYear, toShownAverage } from "./see-results";
import { FEWEST_STUDENTS } from "./small-groups";

/** Whom to help, by class and name. No number stands beside anybody. */
export const studentRowSchema = z.object({
  className: z.string(),
  initials: z.string(),
  name: z.string(),
  personId: z.string(),
});

/** What teachers closed in one grade and subject this year. */
export const squareMarksSchema = z.object({
  /** Who didn't reach the pass mark in the term. Empty for whoever may not see who. */
  below: z.array(studentRowSchema),
  /** Null where nothing holds anybody back. */
  pass: z.number().nullable(),
  scale: scaleSchema,
  terms: z.array(
    z.object({
      average: z.number(),
      key: z.string(),
      /** From the worst mark (0) to the best (1). */
      share: z.number(),
    }),
  ),
});

type Closed = { classId: string; personId: string; termKey: string; value: number };

/** Every closed mark of a grade in a subject. A big school has a few thousand. */
function readClosed(
  db: SchoolsDb,
  { gradeKey, subjectKey, yearId }: { gradeKey: string; subjectKey: string; yearId: string },
): Promise<Closed[]> {
  return db
    .execute<Closed>(sql`
    SELECT result.class_id AS "classId", enrollment.person_id AS "personId",
      result.term_key AS "termKey", (result.calculated->>'value')::float AS value
    FROM school_classes class
      JOIN class_subjects subject ON subject.class_id = class.id AND subject.subject_key = ${subjectKey}
      JOIN term_results result ON result.class_subject_id = subject.id
      JOIN enrollments enrollment ON enrollment.id = result.enrollment_id
    WHERE class.year_id = ${yearId}::uuid AND result.term_key IS NOT NULL
      AND result.closed_at IS NOT NULL AND result.calculated->>'value' IS NOT NULL
      AND result.calculated->>'gradeKey' = ${gradeKey}`)
    .then(({ rows }) => rows);
}

async function nameStudents(db: SchoolsDb, closed: readonly Closed[]) {
  const people = await db.query.schoolPeople.findMany({
    where: { id: { in: closed.map(({ personId }) => personId) } },
  });

  const classes = await db.query.schoolClasses.findMany({
    columns: { id: true, name: true },
    where: { id: { in: closed.map(({ classId }) => classId) } },
  });

  const classNames = new Map(classes.map(({ id, name }) => [id, name]));

  return closed
    .flatMap(({ classId, personId }) => {
      const person = people.find(({ id }) => id === personId);

      return person
        ? [
            {
              className: classNames.get(classId) ?? "",
              initials: getInitials(person),
              name: getFullName(person),
              personId,
            },
          ]
        : [];
    })
    .toSorted((a, b) => byClassAndName(a, b));
}

/** How one grade's marks went in a subject, term by term. Null while nobody closed any. */
export async function readSquareMarks({
  canSeeStudents,
  db,
  gradeKey,
  subjectKey,
  termKey,
  year: { id: yearId, rules, terms },
}: {
  canSeeStudents: boolean;
  db: SchoolsDb;
  gradeKey: string;
  subjectKey: string;
  termKey: string;
  year: OpenYear;
}): Promise<z.output<typeof squareMarksSchema> | null> {
  const scale = ruleFor({ grade: gradeKey, rules: rules.scales, stages: rules.stages });

  if (!isMarked(scale) || scale.kind !== "number") {
    return null;
  }

  const closed = await readClosed(db, { gradeKey, subjectKey, yearId });
  const byTerm = Map.groupBy(closed, (one) => one.termKey);

  const shown = terms.flatMap(({ key }) => {
    const own = byTerm.get(key) ?? [];

    if (new Set(own.map(({ personId }) => personId)).size < FEWEST_STUDENTS) {
      return [];
    }

    const average = toShownAverage(own.reduce((sum, { value }) => sum + value, 0) / own.length);
    return [{ average, key, share: toShare({ scale, value: average }) }];
  });

  const below = (byTerm.get(termKey) ?? []).filter(({ value }) => !passes({ scale, value }));

  return shown.length > 0
    ? {
        below: canSeeStudents ? await nameStudents(db, below) : [],
        pass: getPassMark(scale),
        scale,
        terms: shown,
      }
    : null;
}
