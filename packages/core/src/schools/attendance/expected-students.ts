import "server-only";
import { type SchoolYear } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { nameClassmates, sortClassmates } from "../day/shown-name";
import { findPlace } from "../places/find-place";

type ClassYear = Pick<SchoolYear, "endsOn" | "startsOn" | "state">;

/**
 * The day to read a class on: today, or the nearest day of its year. Before the first one its teacher is getting
 * ready for whoever is coming, and after the last it's still whoever was there.
 */
export function pickClassDay({
  now,
  timeZone,
  year: { endsOn, startsOn, state },
}: {
  now: Date;
  timeZone: string;
  year: ClassYear;
}): Date {
  const today = getSchoolDay({ now, timeZone });

  if (state === "closed" || today > endsOn) {
    return endsOn;
  }

  return today < startsOn ? startsOn : today;
}

export async function readClassDay({
  classId,
  db,
  now,
  school: { timeZone },
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
}): Promise<Date> {
  const { year } = await db.schoolClass.findUniqueOrThrow({
    select: { year: { select: { endsOn: true, startsOn: true, state: true } } },
    where: { id: classId },
  });

  return pickClassDay({ now, timeZone, year });
}

/** In the class on a day, its first and last ones included. */
export function inClassOn({ classId, day }: { classId: string; day: Date }) {
  return { OR: [{ endsOn: null }, { endsOn: { gte: day } }], classId, startsOn: { lte: day } };
}

/**
 * Whom a roll is about, named and in the school's order: who was expected when it was taken, or, before
 * that, who's in the class that day.
 */
export async function listExpectedStudents({
  classId,
  day,
  db,
  expected,
  school: { place: code, settings },
}: {
  classId: string;
  day: Date;
  db: SchoolsDb;
  expected: readonly string[] | null;
  school: Pick<SchoolFacts, "place" | "settings">;
}) {
  const enrollments = await db.enrollment.findMany({
    include: { person: true },
    where: expected ? { classId, id: { in: [...expected] } } : inClassOn({ classId, day }),
  });

  const { languages, rollOrder } = findPlace({ changes: settings.place, code });
  const nameOf = nameClassmates(enrollments.map(({ person }) => person));

  return sortClassmates({
    language: languages[0] ?? "en",
    order: rollOrder,
    students: enrollments,
  }).map(({ id, number, person }) => ({
    enrollmentId: id,
    name: nameOf(person),
    number,
    personId: person.id,
  }));
}
