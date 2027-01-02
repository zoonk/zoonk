import { type SchoolYear } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { byClassName } from "../classes/class-order";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { isMarked, toShare } from "../places/scale-values";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";
import { type ResultRow, countAnswers, countMarks, hasResults } from "./count-results";
import { POINT_COLUMNS, addWriting, pointsBetween } from "./read-points";
import { FEWEST_STUDENTS, listShown } from "./small-groups";

/** How a grade writes has no number beside it. */
const NO_NUMBER = { average: null, averageBefore: null, before: null, students: null };

/** The first is what a page opens with. */
const MEASURES = ["marks", "answers"] as const;
const measure = z.enum(MEASURES).meta({ id: "ResultsMeasure" });
export type Measure = z.output<typeof measure>;

const shareSchema = z.object({
  /** The marks' average as the school writes it, from its worst mark to its best. Null for answers and for levels. */
  average: z.number().nullable(),
  /** The same the term before. */
  averageBefore: z.number().nullable(),
  /** The term before by the same measure. Null when there's nothing to compare with. */
  before: z.number().nullable(),
  /** From 0 to 1: of the scale for marks, and of the questions for answers. Null for a handful of students. */
  share: z.number().nullable(),
  /** How many it's from. Null with its share, or it would say how small a group is. */
  students: z.int().nullable(),
});

const cellSchema = shareSchema.extend({
  gradeKey: z.string(),
  /** Nothing was answered or marked there, and it opens on how they write. */
  isWriting: z.literal(true).optional(),
  subjectKey: z.string(),
});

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
  /** By grade: what its marks are on. */
  scales: z.record(z.string(), scaleSchema),
  subjects: z.array(namedSchema),
  termKey: z.string(),
  /** The terms that began, first to last. */
  terms: z.array(namedSchema),
});
export type Results = z.output<typeof resultsSchema>;

const inSchool = z.strictObject({ schoolId: uuidSchema() });

export const askedResultsSchema = inSchool.extend({
  measure: measure.nullable().describe("Marks when the term has any, else answers"),
  termKey: z.string().nullable().describe("The last one that began"),
});

export type OpenYear = Pick<SchoolYear, "endsOn" | "id" | "startsOn" | "state"> & {
  rules: YearRules;
  terms: YearRules["terms"];
};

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
  return { ...year, rules, terms: terms.length > 0 ? terms : rules.terms.slice(0, 1) };
}

const PERCENT = 100;

/** A whole percent, as it's shown: a finer number says more about who's in the group than about how it is. */
const toWhole = (share: number) => Math.round(share * PERCENT) / PERCENT;

const TENTHS = 10;

/** An average to a tenth, as finely as a mark is written and no finer. */
export const toShownAverage = (average: number) => Math.round(average * TENTHS) / TENTHS;

type Group = { measure: Measure; rows: readonly ResultRow[]; rules: YearRules };

/** Rows that are one group added up, with the scale of its marks. Null for a handful of students. */
function addUp({ rows, rules }: Pick<Group, "rows" | "rules">) {
  const [first] = rows;
  const count = rows.reduce((total, row) => total + row.count, 0);

  return !first || count === 0 || countStudents(rows) < FEWEST_STUDENTS
    ? null
    : {
        average: rows.reduce((total, row) => total + row.sum, 0) / count,
        scale: ruleFor({ grade: first.gradeKey, rules: rules.scales, stages: rules.stages }),
      };
}

/** One share of the best there could be. */
export function toShareOf({ measure: by, ...group }: Group): number | null {
  const added = addUp(group);

  if (!added || by === "answers") {
    return added && toWhole(added.average);
  }

  const { average, scale } = added;
  return isMarked(scale) ? toWhole(toShare({ scale, value: average })) : null;
}

/** The same as a mark on the grade's own scale. Null where a number says nothing to who marks there. */
function toAverageOf({ measure: by, ...group }: Group): number | null {
  const added = by === "marks" ? addUp(group) : null;
  return added?.scale?.kind === "number" ? toShownAverage(added.average) : null;
}

const keyOf = ({ gradeKey, subjectKey }: ResultRow) => `${gradeKey}:${subjectKey}`;

const countStudents = (rows: readonly ResultRow[]) =>
  new Set(rows.flatMap(({ people }) => people)).size;

/** The classes that are shown, square by square. */
const listClasses = (rows: readonly ResultRow[]) =>
  [...Map.groupBy(rows, keyOf).values()].flatMap((own) =>
    listShown({ count: countStudents, idOf: ({ classId }) => classId, rows: own }),
  );

type Found = Awaited<ReturnType<typeof readResultsYear>>;

/**
 * The term somebody asked for, or the last one with anything to show: a new one has nothing until its first
 * marks close, and the one before it is what there is to see.
 */
async function pickTerm(
  db: SchoolsDb,
  {
    asked,
    now,
    timeZone,
    year: { id: yearId, terms },
  }: { asked: string | null; now: Date; timeZone: string; year: NonNullable<Found> },
) {
  const own = terms.find(({ key }) => key === asked);
  const latest = own ? [own] : terms.toReversed();

  for (const term of latest) {
    // oxlint-disable-next-line no-await-in-loop -- The last one nearly always has something.
    const has = await hasResults(db, { now, term, timeZone, yearId });

    if (has.answers || has.marks) {
      return { has, term };
    }
  }

  const [term] = latest;
  return term ? { has: { answers: false, marks: false }, term } : null;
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
  withWriting = false,
}: {
  asked: Pick<z.output<typeof askedResultsSchema>, "measure" | "termKey">;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  /** Also the squares with only how they write, which have no number to take out or ask about. */
  withWriting?: boolean;
}): Promise<Results | null> {
  const year = await readResultsYear({ db, now, school });
  const { timeZone } = school;
  const picked = year && (await pickTerm(db, { asked: asked.termKey, now, timeZone, year }));

  if (!year || !picked) {
    return null;
  }

  const { id: yearId, rules, terms } = year;
  const { has, term } = picked;
  const measures = MEASURES.filter((one) => has[one]);
  const by = measures.find((one) => one === asked.measure) ?? measures[0] ?? "marks";
  const last = terms[terms.indexOf(term) - 1];
  const count = by === "marks" ? countMarks : countAnswers;
  const counted = await count(db, { last, now, term, timeZone, yearId });
  const rows = counted.filter(({ isNow }) => isNow);
  const before = counted.filter(({ isNow }) => !isNow);

  const written = withWriting
    ? await db.query.resultTallies.findMany({
        columns: POINT_COLUMNS,
        where: pointsBetween({ from: parseIsoDay(term.starts), to: parseIsoDay(term.ends) }),
      })
    : [];

  const classes = await db.query.schoolClasses.findMany({
    columns: { id: true, name: true },
    where: { yearId },
  });

  const names = new Map(classes.map(({ id, name }) => [id, name]));

  const share = (some: readonly ResultRow[]) => toShareOf({ measure: by, rows: some, rules });
  const average = (some: readonly ResultRow[]) => toAverageOf({ measure: by, rows: some, rules });
  const beforeOf = Map.groupBy(before, keyOf);

  const shown = listClasses(rows);
  const shownBefore = listClasses(before);

  const { squares, writing } = addWriting(
    [...Map.groupBy(rows, keyOf)].flatMap(([key, own]) => {
      const [one] = own;

      return one
        ? [
            {
              average: average(own),
              averageBefore: average(beforeOf.get(key) ?? []),
              before: share(beforeOf.get(key) ?? []),
              gradeKey: one.gradeKey,
              share: share(own),
              students: share(own) === null ? null : countStudents(own),
              subjectKey: one.subjectKey,
            },
          ]
        : [];
    }),
    written,
  );

  const present = {
    grades: new Set([...rows, ...writing].map(({ gradeKey }) => gradeKey)),
    subjects: new Set([...rows, ...writing].map(({ subjectKey }) => subjectKey)),
  };

  const known = new Set(rules.subjects.map(({ key }) => key));

  return {
    cells: [...writing.map((one) => ({ ...one, ...NO_NUMBER })), ...squares],
    classes: rows
      .map((row) => {
        const was = shownBefore.filter(
          (one) => one.classId === row.classId && keyOf(one) === keyOf(row),
        );

        return {
          average: shown.includes(row) ? average([row]) : null,
          averageBefore: average(was),
          before: share(was),
          gradeKey: row.gradeKey,
          id: row.classId,
          name: names.get(row.classId) ?? "",
          share: shown.includes(row) ? share([row]) : null,
          students: shown.includes(row) ? row.people.length : null,
          subjectKey: row.subjectKey,
        };
      })
      .toSorted((a, b) => byClassName(a.name, b.name)),
    grades: rules.stages
      .flatMap(({ grades }) => grades)
      .filter(({ key }) => present.grades.has(key)),
    languages: rules.languages,
    measure: by,
    measures,
    scales: Object.fromEntries(
      [...present.grades].flatMap((grade) => {
        const scale = ruleFor({ grade, rules: rules.scales, stages: rules.stages });
        return scale ? [[grade, scale]] : [];
      }),
    ),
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
  run: ({ db, now, school }, asked) => readResults({ asked, db, now, school, withWriting: true }),
  target: ({ schoolId }) => ({ school: schoolId }),
});
