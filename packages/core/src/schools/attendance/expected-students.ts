import "server-only";
import { type SchoolYear } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, inClassOn as notLeftOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { nameClassmates, sortClassmates } from "../day/shown-name";
import { findPlace } from "../places/find-place";

/** In the class on a day, its first and last ones included. */
export function inClassOn({ classId, day }: { classId: string; day: Date }) {
  return { OR: [{ endsOn: null }, { endsOn: { gte: day } }], classId, startsOn: { lte: day } };
}

type ClassYear = Pick<SchoolYear, "endsOn" | "startsOn" | "state">;

/**
 * Whom a class has now. Before its year's first day that's whoever is coming, since its teacher is getting
 * ready for them, and after the last one whoever was there then. Somebody who left is out of it from the day after,
 * whatever the year did since.
 */
export function inClassNow({
  classId,
  now,
  timeZone,
  year: { endsOn, startsOn, state },
}: {
  classId: string;
  now: Date;
  timeZone: string;
  year: ClassYear;
}) {
  const today = getSchoolDay({ now, timeZone });

  if (state === "closed") {
    return inClassOn({ classId, day: endsOn });
  }

  const [day = today] = [today, startsOn].toSorted((a, b) => b.getTime() - a.getTime());
  return { AND: [inClassOn({ classId, day: day > endsOn ? endsOn : day }), notLeftOn(today)] };
}

export async function readInClassNow({
  classId,
  db,
  now,
  school: { timeZone },
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
}) {
  const { year } = await db.schoolClass.findUniqueOrThrow({
    select: { year: { select: { endsOn: true, startsOn: true, state: true } } },
    where: { id: classId },
  });

  return inClassNow({ classId, now, timeZone, year });
}

/** Students of a class, named and in the school's order. */
export async function listClassmates({
  db,
  school: { place: code, settings },
  where,
}: {
  db: SchoolsDb;
  school: Pick<SchoolFacts, "place" | "settings">;
  /** Whoever is in it on a day, now, or by name. */
  where:
    | ReturnType<typeof inClassNow | typeof inClassOn>
    | { classId: string; id: { in: string[] } };
}) {
  const enrollments = await db.enrollment.findMany({ include: { person: true }, where });

  const { languages, rollOrder } = findPlace({ changes: settings.place, code });
  const nameOf = nameClassmates(enrollments.map(({ number, person }) => ({ ...person, number })));

  return sortClassmates({
    language: languages[0] ?? "en",
    order: rollOrder,
    students: enrollments,
  }).map(({ id, number, person }) => ({
    enrollmentId: id,
    name: nameOf({ ...person, number }),
    number,
    personId: person.id,
    /** The record they're kept under, when this one was joined to another. */
    wholeId: person.mergedIntoId ?? person.id,
  }));
}
