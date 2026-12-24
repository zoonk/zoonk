import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { nameClassmates, sortClassmates } from "../day/shown-name";
import { findPlace } from "../places/find-place";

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
  }));
}
