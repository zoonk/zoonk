import "server-only";
import { type Filter, type SchoolYear, foundRow } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, notLeftOn, openOnDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { nameClassmates, sortClassmates } from "../day/shown-name";
import { findPlace } from "../places/find-place";

/** In the class on a day, its first and last ones included. */
export function inClassOn({ classId, day }: { classId: string; day: Date }) {
  return { ...openOnDay(day), classId } satisfies Filter<"enrollments">;
}

type ClassYear = Pick<SchoolYear, "endsOn" | "startsOn" | "state">;

/**
 * Whom the classes of a year have now. Before its first day that's whoever is coming, since their teachers are
 * getting ready for them, and after the last one whoever was there then. Somebody who left is out of it from
 * the day after, whatever the year did since.
 */
export function inAnyClassNow({
  now,
  timeZone,
  year: { endsOn, startsOn, state },
}: {
  now: Date;
  timeZone: string;
  year: ClassYear;
}) {
  const today = getSchoolDay({ now, timeZone });

  if (state === "closed") {
    return openOnDay(endsOn);
  }

  const [day = today] = [today, startsOn].toSorted((a, b) => b.getTime() - a.getTime());

  return {
    AND: [openOnDay(day > endsOn ? endsOn : day), notLeftOn(today)],
  } satisfies Filter<"enrollments">;
}

/** Whom one class has now. */
export function inClassNow({
  classId,
  ...asked
}: Parameters<typeof inAnyClassNow>[0] & { classId: string }) {
  return { ...inAnyClassNow(asked), classId } satisfies Filter<"enrollments">;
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
  const { year } = foundRow(
    await db.query.schoolClasses.findFirst({
      columns: {},
      where: { id: classId },
      with: { year: { columns: { endsOn: true, startsOn: true, state: true } } },
    }),
  );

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
  const enrollments = await db.query.enrollments.findMany({ where, with: { person: true } });

  const { languages, rollOrder } = findPlace({ changes: settings.place, code });
  const nameOf = nameClassmates(enrollments.map(({ number, person }) => ({ ...person, number })));

  return sortClassmates({
    language: languages[0] ?? "en",
    order: rollOrder,
    students: enrollments,
  }).map(({ gradeKey, id, number, person }) => ({
    enrollmentId: id,
    gradeKey,
    name: nameOf({ ...person, number }),
    number,
    personId: person.id,
    /** The record they're kept under, when this one was joined to another. */
    wholeId: person.mergedIntoId ?? person.id,
  }));
}
