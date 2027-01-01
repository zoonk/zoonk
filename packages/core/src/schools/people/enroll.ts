import "server-only";
import { type Enrollment, type Filter, eq, foundRow, gte, matching, sql, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { holdYears } from "../years/saved-year";

/** Two changes to one person's classes or days wait for each other. */
export async function holdPerson(db: SchoolsDb, personId: string): Promise<void> {
  await db.execute(sql`SELECT 1 FROM school_people WHERE id = ${personId}::uuid FOR NO KEY UPDATE`);
}

/** Several at once, always in one order, so two changes to the same ones wait instead of stopping each other. */
export async function holdPeople(db: SchoolsDb, personIds: readonly string[]): Promise<void> {
  await db.execute(sql`
    SELECT 1 FROM school_people WHERE id = ANY(${sql.param([...personIds])}::uuid[])
    ORDER BY id FOR NO KEY UPDATE`);
}

/** One that ended before its first day never began. */
export const BEGAN = {
  RAW: (row) => gte(row.endsOn, row.startsOn),
} satisfies Filter<"enrollments">;

/** Places that go past a day. One that never began isn't one. */
export function goingPast(day: Date) {
  return {
    OR: [{ endsOn: { isNull: true } }, { ...BEGAN, endsOn: { gt: day } }],
  } satisfies Filter<"enrollments">;
}

/** Whoever is in a class at any time from a day on, whose numbers nobody else can have. */
export function inClassFrom(day: Date) {
  return {
    OR: [{ endsOn: { isNull: true } }, { ...BEGAN, endsOn: { gte: day } }],
  } satisfies Filter<"enrollments">;
}

/** The class's first number that's free from a day on, for their card and their way in. Its year is held. */
async function findNumber(
  db: SchoolsDb,
  { classId, startsOn }: { classId: string; startsOn: Date },
): Promise<number> {
  const theirs = await db.query.enrollments.findMany({
    columns: { number: true },
    where: { ...inClassFrom(startsOn), classId, number: { isNotNull: true } },
  });

  const taken = new Set(theirs.map(({ number }) => number));
  const free = Array.from({ length: taken.size + 1 }, (_, index) => index + 1);
  return free.find((number) => !taken.has(number)) ?? taken.size + 1;
}

/** The grade they're in, when the class has it. Which of several others it is takes a person to say. */
function pickGrade({
  gradeKeys,
  picked,
  was,
}: {
  gradeKeys: readonly string[];
  picked: string | undefined;
  was: string | undefined;
}): string {
  const wanted = picked ?? was;

  if (wanted && gradeKeys.includes(wanted)) {
    return wanted;
  }

  const [only, ...others] = gradeKeys;
  return only && others.length === 0 && !picked ? only : refuse("whichGrade");
}

/** Puts a student in a class from a day on. */
export async function enroll({
  classId,
  db,
  gradeKey: picked,
  personId,
  startsOn,
  was,
}: {
  classId: string;
  db: SchoolsDb;
  /** What someone picked for them in a class of several grades. */
  gradeKey?: string;
  personId: string;
  startsOn: Date;
  /** The grade they were in until now. */
  was?: string;
}): Promise<{ id: string }> {
  const into = await db.query.schoolClasses.findFirst({
    columns: { gradeKeys: true },
    where: { id: classId },
    with: { year: { columns: { endsOn: true, id: true } } },
  });

  if (!into) {
    return refuse("noClass");
  }

  const states = await holdYears(db, [into.year.id]);
  const state = states.get(into.year.id);

  if (state === "closed" || startsOn > into.year.endsOn) {
    return refuse("closedYear");
  }

  return db
    .insert(tables.enrollments)
    .values({
      classId,
      // One person has one open place. A draft's opens with its year.
      endsOn: state === "draft" ? into.year.endsOn : null,
      gradeKey: pickGrade({ gradeKeys: into.gradeKeys, picked, was }),
      number: await findNumber(db, { classId, startsOn }),
      personId,
      startsOn,
    })
    .returning({ id: tables.enrollments.id })
    .then(foundRow);
}

/** Whether anyone wrote something about this student in this class, which a correction must not lose. */
export async function isEnrollmentUsed(db: SchoolsDb, enrollmentId: string): Promise<boolean> {
  const used = await db.query.enrollments.findFirst({
    columns: { id: true },
    where: {
      OR: [{ absentMarks: true }, { marks: true }, { results: true }, { works: true }],
      id: enrollmentId,
    },
  });

  if (used) {
    return true;
  }

  const rolls = await db.$count(
    tables.attendanceRolls,
    matching.attendanceRolls({ expected: { arrayContains: [enrollmentId] } }),
  );

  return rolls > 0;
}

export type Place = Enrollment & {
  schoolClass: { year: { endsOn: Date; id: string; state: string } };
};

const WITH_YEAR = {
  with: {
    schoolClass: {
      columns: {},
      with: { year: { columns: { endsOn: true, id: true, state: true } } },
    },
  },
} as const;

/**
 * What someone still has after a day, planned classes too, held so nothing else changes them. A closed year's
 * is what it was, so it isn't among them.
 */
export async function holdPlaces({
  db,
  day,
  kind,
  personId,
}: {
  db: SchoolsDb;
  day: Date;
  kind?: Enrollment["kind"];
  personId: string;
}): Promise<Place[]> {
  await holdPerson(db, personId);

  const where = {
    ...goingPast(day),
    ...(kind && { kind }),
    personId,
  } satisfies Filter<"enrollments">;

  const found = await db.query.enrollments.findMany({ ...WITH_YEAR, where });

  const states = await holdYears(db, [...new Set(found.map((row) => row.schoolClass.year.id))]);
  return found.filter((row) => states.get(row.schoolClass.year.id) !== "closed");
}

/** Ends places on a day, which still counts. One that would have begun after it never does. */
export async function endPlaces({
  day,
  db,
  now,
  places,
  why,
}: {
  day: Date;
  db: SchoolsDb;
  now: Date;
  places: readonly Place[];
  why: "joined" | "left" | "moved";
}): Promise<void> {
  for (const { id, startsOn } of places) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    if (startsOn > day && (await isEnrollmentUsed(db, id))) {
      return refuse("tooEarly");
    }
  }

  await db
    .update(tables.enrollments)
    .set({ endsOn: day, updatedAt: now, whyEnded: why })
    .where(matching.enrollments({ id: { in: places.map(({ id }) => id) } }));
}

/** In a year that's held, puts an end back as it was. Whoever's number somebody got since takes the next free one. */
export async function restoreEnd(
  db: SchoolsDb,
  { endsOn, id, whyEnded }: { endsOn: Date | null; id: string; whyEnded: string | null },
): Promise<void> {
  const { classId, number, startsOn } = foundRow(
    await db.query.enrollments.findFirst({ where: { id } }),
  );

  const isTaken =
    number !== null &&
    (await db.$count(
      tables.enrollments,
      matching.enrollments({
        ...inClassFrom(startsOn),
        classId,
        id: { ne: id },
        number,
        ...(endsOn && { startsOn: { lte: endsOn } }),
      }),
    )) > 0;

  foundRow(
    await db
      .update(tables.enrollments)
      .set({
        endsOn,
        whyEnded,
        ...(isTaken && { number: await findNumber(db, { classId, startsOn }) }),
      })
      .where(eq(tables.enrollments.id, id))
      .returning({ id: tables.enrollments.id }),
  );
}
