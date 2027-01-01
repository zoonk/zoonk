import "server-only";
import { type Filter, asc, foundRow, sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { NOT_ON_A_PATH } from "../paths/path-shape";
import { type Localized } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { HOMEWORK_KINDS, isHomework, toSkillItemId } from "./mark-columns";
import { type AskedWork, readWorkSays } from "./read-work-says";

export type BookSubject = { id: string; key: string; name: Localized };

export type BookAsked = {
  classId: string;
  /** Every subject of the class when it's left out. */
  classSubjectIds?: readonly string[] | null;
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "id" | "place" | "settings" | "timeZone">;
};

/** Every place someone has had in a class, unless they left before day one. */
function readPlaces(db: SchoolsDb, where: Filter<"enrollments">) {
  return db.query.enrollments.findMany({
    orderBy: { startsOn: "asc" },
    where: {
      ...where,
      OR: [
        { endsOn: { isNull: true } },
        { RAW: ({ endsOn, startsOn }) => sql`${endsOn} >= ${startsOn}` },
      ],
    },
    with: { person: true, schoolClass: { columns: {}, with: { subjects: true } } },
  });
}

export type Place = Awaited<ReturnType<typeof readPlaces>>[number];

function readColumns(db: SchoolsDb, classSubjectIds: string[]) {
  return db.query.markColumns.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { classSubjectId: { in: [...classSubjectIds] } },
    with: { assignment: true, marks: true },
  });
}

type SavedColumn = Awaited<ReturnType<typeof readColumns>>[number];

/** A column with its marks at hand by student, since every cell of the class asks for its own. */
export type ColumnRow = Omit<SavedColumn, "marks"> & {
  /** The grades its official skill is of. Null for a column that isn't a skill's. */
  gradeKeys: readonly string[] | null;
  hasMarks: boolean;
  markOf: ReadonlyMap<string, SavedColumn["marks"][number]>;
};

function toColumnRow(
  { marks, ...column }: SavedColumn,
  gradesOf: ReadonlyMap<string, readonly string[]>,
): ColumnRow {
  const itemId = toSkillItemId(column);

  return {
    ...column,
    gradeKeys: itemId === null ? null : (gradesOf.get(itemId) ?? []),
    hasMarks: marks.some(({ level, number }) => (level ?? number) !== null),
    markOf: new Map(marks.map((mark) => [mark.enrollmentId, mark])),
  };
}

/** Which grades each official skill with a column is of. */
async function readSkillGrades(db: SchoolsDb, columns: readonly SavedColumn[]) {
  const ids = new Set(columns.flatMap((column) => toSkillItemId(column) ?? []));

  const items =
    ids.size > 0
      ? await db.query.curriculumItems.findMany({
          columns: { gradeKeys: true, id: true },
          where: { id: { in: [...ids] } },
        })
      : [];

  return new Map(items.map(({ gradeKeys, id }) => [id, gradeKeys]));
}

function readHomework(db: SchoolsDb, classSubjectIds: string[]): Promise<AskedWork[]> {
  return db.query.assignments.findMany({
    columns: { content: false },
    orderBy: { createdAt: "asc" },
    where: {
      ...NOT_ON_A_PATH,
      classSubjectId: { in: [...classSubjectIds] },
      columns: false,
      givenById: { isNotNull: true },
      kind: { in: [...HOMEWORK_KINDS] },
    },
  });
}

/** Each student's places this year, the first one first, in this class and any other that had them. */
async function readYearPlaces({ classId, db }: Pick<BookAsked, "classId" | "db">) {
  const [places, theirs] = await Promise.all([
    readPlaces(db, { classId }),
    readPlaces(db, {
      classId: { ne: classId },
      kind: "main",
      person: { enrollments: { classId } },
      schoolClass: { year: { classes: { id: classId } } },
    }),
  ]);

  // Whoever left this class before day one was never in it.
  const were = new Set(places.map(({ personId }) => personId));
  const elsewhere = theirs.filter(({ personId }) => were.has(personId));

  // A support group beside their own class has marks of its own, which stay there.
  const inExtra = new Set(
    places.flatMap(({ kind, personId }) => (kind === "main" ? [] : personId)),
  );

  const others = elsewhere.filter(({ personId }) => !inExtra.has(personId));

  const every = [...places, ...others].toSorted(
    (a, b) => a.startsOn.getTime() - b.startsOn.getTime(),
  );

  return { others, places, placesOf: Map.groupBy(every, ({ personId }) => personId) };
}

async function readColumnsAndWork({
  db,
  now,
  school,
  subjectIds,
}: Pick<BookAsked, "db" | "now" | "school"> & { subjectIds: string[] }) {
  const saved = await readColumns(db, subjectIds);
  const gradesOf = await readSkillGrades(db, saved);
  const columns = saved.map((column) => toColumnRow(column, gradesOf));

  const homework = columns.some((column) => isHomework(column))
    ? await readHomework(db, subjectIds)
    : [];

  const work = await readWorkSays({
    asked: [...columns.flatMap(({ assignment }) => assignment ?? []), ...homework],
    db,
    now,
    timeZone: school.timeZone,
  });

  return { columns, homework, work };
}

/** Everything a class's marks are worked out from, read once. */
export async function readBookRows({ classId, classSubjectIds, db, now, school }: BookAsked) {
  const [found, { others, places, placesOf }] = await Promise.all([
    db.query.schoolClasses.findFirst({
      where: { id: classId },
      with: { subjects: { orderBy: { id: "asc" } }, year: true },
    }),
    readYearPlaces({ classId, db }),
  ]);

  const { subjects: every, year, ...row } = foundRow(found);

  const rules = yearRulesSchema.parse(year.rules);
  const names = new Map(rules.subjects.map(({ key, name }) => [key, name]));

  const subjects: BookSubject[] = orderSubjects(every, rules)
    .filter(({ id }) => classSubjectIds?.includes(id) ?? true)
    .map(({ id, subjectKey }) => ({
      id,
      key: subjectKey,
      name: names.get(subjectKey) ?? { en: subjectKey },
    }));

  const keys = new Set(subjects.map(({ key }) => key));

  const subjectKeyOf = new Map(
    [...every, ...others.flatMap(({ schoolClass }) => schoolClass.subjects)]
      .filter(({ subjectKey }) => keys.has(subjectKey))
      .map(({ id, subjectKey }) => [id, subjectKey]),
  );

  const subjectIds = [...subjectKeyOf.keys()];

  // What was closed waits for nothing the columns say, so both go together.
  const [{ columns, homework, work }, results] = await Promise.all([
    readColumnsAndWork({ db, now, school, subjectIds }),
    db.query.termResults.findMany({
      where: {
        enrollment: { personId: { in: [...placesOf.keys()] }, schoolClass: { yearId: year.id } },
      },
    }),
  ]);

  const days = new Map<number, Date>();

  function toDayHere(moment: Date) {
    const time = moment.getTime();
    const known = days.get(time);

    if (known) {
      return known;
    }

    const day = getSchoolDay({ now: moment, timeZone: school.timeZone });
    days.set(time, day);
    return day;
  }

  return {
    classId,
    columns,
    homework,
    name: row.name,
    otherClassIds: [...new Set(others.map((place) => place.classId))],
    places,
    placesOf,
    resultOf: new Map(
      results.map((one) => [`${one.enrollmentId}:${one.classSubjectId}:${one.termKey}`, one]),
    ),
    row,
    rules,
    subjectKeyOf,
    subjects,
    toDayHere,
    work,
    year,
  };
}

export type BookRows = Awaited<ReturnType<typeof readBookRows>>;
