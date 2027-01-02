import { sql } from "@zoonk/db";
import { getIsoDay, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList, defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolReach } from "../access/reach";
import { getOldestToFinish } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { byClassName } from "../classes/class-order";
import { nameCourses } from "../classes/name-courses";
import { type YearRules } from "../places/year-schema";
import { readUseOf } from "./count-use";
import {
  USE_COLUMNS,
  type UseRow,
  askedMonthSchema,
  countEnrolled,
  fromMonth,
  keepUsed,
  pickMonth,
  toUse,
  toUseCells,
  toUseOfEach,
  usePictureSchema,
  useSquareSchema,
} from "./read-use";
import { readResultsYear } from "./see-results";
import { nameTown } from "./town-parts";

const inSchool = z.strictObject({ month: askedMonthSchema, schoolId: uuidSchema() });
const squareShape = { gradeKey: z.string().min(1), subjectKey: z.string().min(1) };

const startOfMonth = (day: Date) => new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));

/** A town's schools don't start their year on one day, so it looks back from today. */
const TOWN_MONTHS = 12;

const monthsBefore = (day: Date, months: number) =>
  new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() - months, 1));

/** What a year calls the grades and subjects of these squares, in the school's own order. */
function nameInYear(
  rows: readonly Pick<UseRow, "gradeKey" | "subjectKey">[],
  { languages, stages, subjects }: YearRules,
) {
  const grades = new Set(rows.map(({ gradeKey }) => gradeKey));
  const taught = new Set(rows.map(({ subjectKey }) => subjectKey));
  const known = subjects.filter(({ key }) => taught.has(key));

  return {
    grades: stages.flatMap((stage) => stage.grades).filter(({ key }) => grades.has(key)),
    languages,
    subjects: [
      ...known.map(({ key, name }) => ({ key, name })),
      // A course that's a subject goes by its title, which is read outside the school's records.
      ...[...taught]
        .filter((key) => known.every((one) => one.key !== key))
        .map((key) => ({ key, name: { en: key } })),
    ],
  };
}

/** What a school did in the year it's in, month by month. Null before its first one. */
export async function readSchoolUse({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<{ rows: UseRow[]; rules: YearRules } | null> {
  const year = await readResultsYear({ db, now, school });

  return (
    year && {
      rows: await db.query.resultTallies.findMany({
        columns: USE_COLUMNS,
        where: fromMonth(startOfMonth(parseIsoDay(year.rules.starts))),
      }),
      rules: year.rules,
    }
  );
}

/** A language is called by its course, which is everyone's. */
async function nameItsSubject(
  seen: z.output<typeof useSquareSchema> | null,
): Promise<z.output<typeof useSquareSchema> | null> {
  const [subject] = seen ? await nameCourses([seen.subject]) : [];
  return seen && { ...seen, subject: subject ?? seen.subject };
}

/** How much a school's students do, by grade and subject, a month at a time. */
export const seeUse = defineSchoolRead({
  area: "results",
  complete: async (seen) => seen && { ...seen, subjects: await nameCourses(seen.subjects) },
  input: inSchool,
  name: "seeUse",
  output: usePictureSchema.nullable(),
  run: async ({ db, now, school }, { month: asked }) => {
    const use = await readSchoolUse({ db, now, school });

    if (!use) {
      return null;
    }

    const { month, months, rows } = pickMonth(use.rows, asked);
    const used = keepUsed(rows);
    return { ...nameInYear(used, use.rules), cells: toUseCells(used), month, months };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** One of its squares, class by class. */
export const seeUseSquare = defineSchoolRead({
  area: "results",
  complete: nameItsSubject,
  input: inSchool.extend({ ...squareShape, month: z.iso.date() }),
  name: "seeUseSquare",
  output: useSquareSchema.nullable(),
  run: async ({ db, now, school: { timeZone, ...school } }, { gradeKey, month, subjectKey }) => {
    const year = await readResultsYear({ db, now, school: { ...school, timeZone } });
    const from = toIsoDay(startOfMonth(parseIsoDay(month)));

    const use = await readUseOf(db, {
      from,
      gradeKeys: [gradeKey],
      now,
      oldestEnd: toIsoDay(getOldestToFinish(from)),
      subjectKey,
      timeZone,
    });

    // Somebody who changed class that month is in both, and once in the grade.
    const { rows: counted } = await db.execute<{
      done: number;
      enrolled: number;
      id: string | null;
      name: string | null;
      students: number;
    }>(sql`
      SELECT class.id, class.name, count(DISTINCT use.person_id)::int AS enrolled, sum(use.done)::int AS done,
        (count(DISTINCT use.person_id) FILTER (WHERE use.done > 0))::int AS students
      FROM ${use} use JOIN school_classes class ON class.id = use.class_id
      WHERE use.month = ${from}::date
      GROUP BY GROUPING SETS ((class.id, class.name), ())`);

    const rows = counted.flatMap(({ id, name, ...row }) =>
      id && name ? [{ ...row, id, name }] : [],
    );

    const whole = counted.filter(({ id }) => id === null);

    const named = year && nameInYear([{ gradeKey, subjectKey }], year.rules);
    const [grade] = named?.grades ?? [];
    const [subject] = named?.subjects ?? [];

    if (!named || !grade || !subject || rows.length === 0) {
      return null;
    }

    const each = toUseOfEach(rows, ({ id }) => id);

    return {
      ...toUse(whole),
      grade,
      languages: named.languages,
      month: from,
      parts: rows
        .map(({ id, name }) => ({ ...toUse([]), ...each.get(id), id, name }))
        .toSorted((a, b) => byClassName(a.name, b.name)),
      students: countEnrolled(whole),
      subject,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** A town's schools today, and what each did in the last year. One that left is in no number of it. */
export async function readTownUse(
  { now, reach, schools }: { now: Date; reach: SchoolReach; schools: readonly SchoolFacts[] },
  townId: string,
) {
  const inside = schools.filter(({ id }) => id !== townId);
  const town = schools.find(({ id }) => id === townId);
  const today = parseIsoDay(getIsoDay({ now, timeZone: town?.timeZone ?? "UTC" }));

  const rows = await reach.resultTallies.findMany({
    columns: USE_COLUMNS,
    where: {
      ...fromMonth(monthsBefore(today, TOWN_MONTHS - 1)),
      schoolId: { in: inside.map(({ id }) => id) },
    },
  });

  return { inside, rows, town };
}

const inTown = z.strictObject({
  insideId: uuidSchema().nullable().default(null).describe("One of the town's schools"),
  month: askedMonthSchema,
  schoolId: uuidSchema().describe("The town's"),
});

const schoolOf = ({ schoolId }: UseRow) => schoolId;

/** How much the students of a town do, or those of one of its schools, a month at a time. */
export const seeTownUse = defineSchoolList({
  area: "results",
  complete: async (seen) => ({ ...seen, subjects: await nameCourses(seen.subjects) }),
  from: ({ schoolId }) => ({ town: schoolId }),
  input: inTown,
  name: "seeTownUse",
  output: usePictureSchema,
  run: async (reading, { insideId, month: asked, schoolId }) => {
    const { inside, rows: all, town } = await readTownUse(reading, schoolId);
    const { month, months, rows } = pickMonth(all, asked);
    const used = keepUsed(rows.filter((row) => !insideId || row.schoolId === insideId));
    const has = new Set(used.map(({ gradeKey, subjectKey }) => `${gradeKey}:${subjectKey}`));

    return {
      ...nameTown({ inside, squares: used, town }),
      cells: toUseCells(
        rows.filter(({ gradeKey, subjectKey }) => has.has(`${gradeKey}:${subjectKey}`)),
        // One school's number is left out where the town's own would give a smaller one away.
        insideId ? (own) => toUseOfEach(own, schoolOf).get(insideId) ?? toUse([]) : toUse,
      ),
      month,
      months,
    };
  },
});

/** One grade in one subject across a town, school by school. */
export const seeTownUseSquare = defineSchoolList({
  area: "results",
  complete: nameItsSubject,
  from: ({ schoolId }) => ({ town: schoolId }),
  input: z.strictObject({
    ...squareShape,
    month: z.iso.date(),
    schoolId: uuidSchema().describe("The town's"),
  }),
  name: "seeTownUseSquare",
  output: useSquareSchema.nullable(),
  run: async (reading, { gradeKey, month: asked, schoolId, subjectKey }) => {
    const { inside, rows: all, town } = await readTownUse(reading, schoolId);

    // The month is the town's, as in the picture it's opened from: this grade may have done nothing in it.
    const { month, rows: inMonth } = pickMonth(all, asked);

    const rows = inMonth.filter(
      (row) => row.gradeKey === gradeKey && row.subjectKey === subjectKey,
    );

    const {
      grades: [grade],
      languages,
      subjects: [subject],
    } = nameTown({ inside, squares: rows, town });

    if (!month || !grade || !subject) {
      return null;
    }

    const each = toUseOfEach(rows, schoolOf);

    return {
      ...toUse(rows),
      grade,
      languages,
      month,
      parts: inside
        .flatMap(({ id, name }) => {
          const use = each.get(id);
          return use ? [{ ...use, id, name }] : [];
        })
        .toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
      students: countEnrolled(rows),
      subject,
    };
  },
});
