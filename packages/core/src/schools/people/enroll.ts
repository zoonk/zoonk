import "server-only";
import { type Enrollment } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { holdYears } from "../years/saved-year";

/** Two changes to one person's classes or days wait for each other. */
export async function holdPerson(db: SchoolsDb, personId: string): Promise<void> {
  await db.$queryRaw`SELECT 1 FROM school_people WHERE id = ${personId}::uuid FOR NO KEY UPDATE`;
}

/** Places that go past a day. One that ended before its first day never began, and isn't one. */
export function goingPast(db: Pick<SchoolsDb, "enrollment">, day: Date) {
  return { OR: [{ endsOn: null }, { endsOn: { gt: day, gte: db.enrollment.fields.startsOn } }] };
}

/** Whoever is in a class at any time from a day on, whose numbers nobody else can have. */
export function inClassFrom(db: SchoolsDb, day: Date) {
  const began = { endsOn: { gte: db.enrollment.fields.startsOn } };
  return { OR: [{ endsOn: null }, { AND: [{ endsOn: { gte: day } }, began] }] };
}

/** The class's first number that's free from a day on, for their card and their way in. Its year is held. */
async function findNumber(
  db: SchoolsDb,
  { classId, startsOn }: { classId: string; startsOn: Date },
): Promise<number> {
  const theirs = await db.enrollment.findMany({
    select: { number: true },
    where: { ...inClassFrom(db, startsOn), classId, number: { not: null } },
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
  const into = await db.schoolClass.findUnique({
    select: { gradeKeys: true, year: { select: { endsOn: true, id: true } } },
    where: { id: classId },
  });

  if (!into) {
    return refuse("noClass");
  }

  const states = await holdYears(db, [into.year.id]);
  const state = states.get(into.year.id);

  if (state === "closed" || startsOn > into.year.endsOn) {
    return refuse("closedYear");
  }

  return db.enrollment.create({
    data: {
      classId,
      // One person has one open place. A draft's opens with its year.
      endsOn: state === "draft" ? into.year.endsOn : null,
      gradeKey: pickGrade({ gradeKeys: into.gradeKeys, picked, was }),
      number: await findNumber(db, { classId, startsOn }),
      personId,
      startsOn,
    },
    select: { id: true },
  });
}

const ANYTHING = { some: {} };

/** Whether anyone wrote something about this student in this class, which a correction must not lose. */
export async function isEnrollmentUsed(db: SchoolsDb, enrollmentId: string): Promise<boolean> {
  const used = await db.enrollment.findFirst({
    select: { id: true },
    where: {
      OR: [
        { absentMarks: ANYTHING },
        { marks: ANYTHING },
        { results: ANYTHING },
        { works: ANYTHING },
      ],
      id: enrollmentId,
    },
  });

  if (used) {
    return true;
  }

  const rolls = await db.attendanceRoll.count({ where: { expected: { has: enrollmentId } } });
  return rolls > 0;
}

export type Place = Enrollment & {
  schoolClass: { year: { endsOn: Date; id: string; state: string } };
};

const WITH_YEAR = {
  schoolClass: { select: { year: { select: { endsOn: true, id: true, state: true } } } },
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
  const where = { ...goingPast(db, day), kind, personId };
  const found = await db.enrollment.findMany({ include: WITH_YEAR, where });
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

  await db.enrollment.updateMany({
    data: { endsOn: day, updatedAt: now, whyEnded: why },
    where: { id: { in: places.map(({ id }) => id) } },
  });
}

/** In a year that's held, puts an end back as it was. Whoever's number somebody got since takes the next free one. */
export async function restoreEnd(
  db: SchoolsDb,
  { endsOn, id, whyEnded }: { endsOn: Date | null; id: string; whyEnded: string | null },
): Promise<void> {
  const { classId, number, startsOn } = await db.enrollment.findUniqueOrThrow({ where: { id } });

  const isTaken =
    number !== null &&
    (await db.enrollment.count({
      where: {
        ...inClassFrom(db, startsOn),
        classId,
        id: { not: id },
        number,
        ...(endsOn && { startsOn: { lte: endsOn } }),
      },
    })) > 0;

  await db.enrollment.update({
    data: {
      endsOn,
      whyEnded,
      ...(isTaken && { number: await findNumber(db, { classId, startsOn }) }),
    },
    where: { id },
  });
}
