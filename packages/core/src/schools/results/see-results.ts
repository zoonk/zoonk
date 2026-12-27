import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { byClassName } from "../classes/class-order";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { isMarked, toShare } from "../places/scale-values";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";
import { type ResultRow, countAnswers, countMarks, hasResults } from "./count-results";

/** Fewer than this and a number is a child's, not a group's. */
export const FEWEST_STUDENTS = 5;

/** The first is what a page opens with. */
const MEASURES = ["marks", "answers"] as const;
const measure = z.enum(MEASURES).meta({ id: "ResultsMeasure" });
export type Measure = z.output<typeof measure>;

const shareSchema = z.object({
  /** The term before by the same measure. Null when there's nothing to compare with. */
  before: z.number().nullable(),
  /** From 0 to 1: of the scale for marks, and of the questions for answers. Null for a handful of students. */
  share: z.number().nullable(),
  students: z.int(),
});

const cellSchema = shareSchema.extend({ gradeKey: z.string(), subjectKey: z.string() });

const classSchema = shareSchema.extend({
  gradeKey: z.string(),
  id: z.string(),
  name: z.string(),
  subjectKey: z.string(),
});

const namedSchema = z.object({ key: z.string(), name: localizedSchema });

const resultsSchema = z.object({
  /** Each square of the picture. One that isn't here has nothing yet. */
  cells: z.array(cellSchema),
  /** The same split by class, in the school's own order and with nobody's name. */
  classes: z.array(classSchema),
  grades: z.array(namedSchema.extend({ short: z.string() })),
  languages: z.array(z.string()),
  measure,
  /** What this term can be looked at by. */
  measures: z.array(measure),
  subjects: z.array(namedSchema),
  termKey: z.string(),
  /** The terms that began, first to last. */
  terms: z.array(namedSchema),
});
export type Results = z.output<typeof resultsSchema>;
export type ResultCell = Results["cells"][number];

const inSchool = z.strictObject({ schoolId: uuidSchema() });

export const askedResultsSchema = inSchool.extend({
  measure: measure.nullable().describe("Marks when the term has any, else answers"),
  termKey: z.string().nullable().describe("The last one that began"),
});

export type OpenYear = { id: string; rules: YearRules; terms: YearRules["terms"] };

/** The year a school is in and its terms so far. Null before its first one. */
export async function readResultsYear({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
}): Promise<OpenYear | null> {
  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const years = await db.query.schoolYears.findMany({ where: { state: { ne: "draft" } } });
  const year = pickCurrentYear({ day, years });

  if (!year) {
    return null;
  }

  const rules = yearRulesSchema.parse(year.rules);
  const terms = rules.terms.filter(({ starts }) => starts <= toIsoDay(day));
  return { id: year.id, rules, terms: terms.length > 0 ? terms : rules.terms.slice(0, 1) };
}

const PERCENT = 100;

/** A whole percent, as it's shown: a finer number says more about who's in the group than about how it is. */
const toWhole = (share: number) => Math.round(share * PERCENT) / PERCENT;

/** Adds up rows that are one group, as one share of the best there could be. Null for a handful of students. */
export function toShareOf({
  measure: by,
  rows,
  rules,
}: {
  measure: Measure;
  rows: readonly ResultRow[];
  rules: YearRules;
}): number | null {
  const [first] = rows;
  const count = rows.reduce((total, row) => total + row.count, 0);

  if (!first || count === 0 || countStudents(rows) < FEWEST_STUDENTS) {
    return null;
  }

  const average = rows.reduce((total, row) => total + row.sum, 0) / count;

  if (by === "answers") {
    return toWhole(average);
  }

  const scale = ruleFor({ grade: first.gradeKey, rules: rules.scales, stages: rules.stages });
  return isMarked(scale) ? toWhole(toShare({ scale, value: average })) : null;
}

const keyOf = ({ gradeKey, subjectKey }: ResultRow) => `${gradeKey}:${subjectKey}`;

const countStudents = (rows: readonly ResultRow[]) =>
  new Set(rows.flatMap(({ people }) => people)).size;

/**
 * The classes that are shown, square by square. A handful of students stays out, and so does the next smallest
 * class while what's left out is still a handful, since the square's own number would give it away.
 */
function listShown(rows: readonly ResultRow[]): ResultRow[] {
  return [...Map.groupBy(rows, keyOf).values()].flatMap((own) => {
    // The same one each time when two are as small, or two looks would show both.
    const bySize = own.toSorted(
      (a, b) => a.people.length - b.people.length || a.classId.localeCompare(b.classId),
    );

    const few = bySize.filter(({ people }) => people.length < FEWEST_STUDENTS);
    const isGivenAway = few.length > 0 && countStudents(few) < FEWEST_STUDENTS;
    return bySize.slice(few.length + (isGivenAway ? 1 : 0));
  });
}

/**
 * The whole school in one picture, by grade and subject, beside the term before. It never says who teaches
 * what and never puts one class over another: they come in the school's own order, each beside itself.
 */
export async function readResults({
  asked,
  db,
  now,
  school,
}: {
  asked: Pick<z.output<typeof askedResultsSchema>, "measure" | "termKey">;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<Results | null> {
  const year = await readResultsYear({ db, now, school });
  const term = year?.terms.find(({ key }) => key === asked.termKey) ?? year?.terms.at(-1);

  if (!year || !term) {
    return null;
  }

  const { id: yearId, rules, terms } = year;
  const { timeZone } = school;
  const has = await hasResults(db, { now, term, timeZone, yearId });
  const measures = MEASURES.filter((one) => has[one]);
  const by = measures.find((one) => one === asked.measure) ?? measures[0] ?? "marks";
  const last = terms[terms.indexOf(term) - 1];
  const count = by === "marks" ? countMarks : countAnswers;
  const counted = await count(db, { last, now, term, timeZone, yearId });
  const rows = counted.filter(({ isNow }) => isNow);
  const before = counted.filter(({ isNow }) => !isNow);

  const classes = await db.query.schoolClasses.findMany({
    columns: { id: true, name: true },
    where: { yearId },
  });

  const names = new Map(classes.map(({ id, name }) => [id, name]));

  const share = (some: readonly ResultRow[]) => toShareOf({ measure: by, rows: some, rules });
  const beforeOf = Map.groupBy(before, keyOf);

  const shown = listShown(rows);
  const shownBefore = listShown(before);

  const present = {
    grades: new Set(rows.map(({ gradeKey }) => gradeKey)),
    subjects: new Set(rows.map(({ subjectKey }) => subjectKey)),
  };

  const known = new Set(rules.subjects.map(({ key }) => key));

  return {
    cells: [...Map.groupBy(rows, keyOf)].flatMap(([key, own]) => {
      const [one] = own;

      return one
        ? [
            {
              before: share(beforeOf.get(key) ?? []),
              gradeKey: one.gradeKey,
              share: share(own),
              students: countStudents(own),
              subjectKey: one.subjectKey,
            },
          ]
        : [];
    }),
    classes: rows
      .map((row) => ({
        before: share(
          shownBefore.filter((one) => one.classId === row.classId && keyOf(one) === keyOf(row)),
        ),
        gradeKey: row.gradeKey,
        id: row.classId,
        name: names.get(row.classId) ?? "",
        share: shown.includes(row) ? share([row]) : null,
        students: row.people.length,
        subjectKey: row.subjectKey,
      }))
      .toSorted((a, b) => byClassName(a.name, b.name)),
    grades: rules.stages
      .flatMap(({ grades }) => grades)
      .filter(({ key }) => present.grades.has(key)),
    languages: rules.languages,
    measure: by,
    measures,
    subjects: [
      ...rules.subjects.filter(({ key }) => present.subjects.has(key)),
      // A course that's a subject goes by its title, which is read outside the school's records.
      ...[...present.subjects]
        .filter((key) => !known.has(key))
        .map((key) => ({ key, name: { en: key } })),
    ].map(({ key, name }) => ({ key, name })),
    termKey: term.key,
    terms: terms.map(({ key, name }) => ({ key, name })),
  };
}

export const seeResults = defineSchoolRead({
  area: "results",
  complete: async (seen) => seen && { ...seen, subjects: await nameCourses(seen.subjects) },
  input: askedResultsSchema,
  name: "seeResults",
  output: resultsSchema.nullable(),
  run: ({ db, now, school }, asked) => readResults({ asked, db, now, school }),
  target: ({ schoolId }) => ({ school: schoolId }),
});
