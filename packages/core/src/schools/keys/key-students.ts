import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, inClassOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";

export const MOST_WRONG_TRIES = 5;

/** Why a concern opens when a child tried too many times. */
export const KEY_STOPPED = "keyStopped";

const PERSON = { calledName: true, familyName: true, givenName: true } as const;

type Name = { calledName: string | null; familyName: string | null; givenName: string };

/** What a child's card says: the name they're called by, which is all a lost card gives away. */
export function toFirstName({ calledName, givenName }: Name): string {
  return calledName ?? givenName;
}

export function toFullName(name: Name): string {
  return [toFirstName(name), name.familyName].filter(Boolean).join(" ");
}

/** Everyone in a class today or soon, so a card is ready before a child's first day, or as its year ended. */
export function listKeyStudents({
  classId,
  db,
  now,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}) {
  const day = getSchoolDay({ now, timeZone: school.timeZone });

  return db.enrollment.findMany({
    orderBy: [{ number: { nulls: "last", sort: "asc" } }, { person: { searchName: "asc" } }],
    select: { gradeKey: true, id: true, number: true, person: { select: PERSON } },
    where: { ...inClassOn(day), classId },
  });
}

/** A child finds themselves by number, so whoever has none gets the next. */
export async function numberStudents(input: Parameters<typeof listKeyStudents>[0]) {
  const { classId, db } = input;
  await db.$queryRaw`SELECT 1 FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`;

  const students = await listKeyStudents(input);
  const last = Math.max(0, ...students.map(({ number }) => number ?? 0));
  const without = students.filter(({ number }) => number === null);

  for (const [index, { id }] of without.entries()) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.enrollment.update({ data: { number: last + index + 1 }, where: { id } });
  }

  return without.length > 0 ? listKeyStudents(input) : students;
}

export async function closeKeyConcern({
  db,
  enrollmentId,
  now,
}: {
  db: SchoolsDb;
  enrollmentId: string;
  now: Date;
}): Promise<void> {
  await db.concern.updateMany({
    data: { closedAt: now, helped: true },
    where: {
      closedAt: null,
      person: { enrollments: { some: { id: enrollmentId } } },
      why: KEY_STOPPED,
    },
  });
}
