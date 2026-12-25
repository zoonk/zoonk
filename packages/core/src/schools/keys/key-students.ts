import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, notLeftOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";

export const MOST_WRONG_TRIES = 5;

/** What saying somebody's name takes. */
export const NAME_PARTS = {
  columns: { calledName: true, familyName: true, givenName: true },
} as const;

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

  return db.query.enrollments.findMany({
    columns: { gradeKey: true, id: true, number: true },
    // Whoever has no number comes last.
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { number: "asc", person: { searchName: "asc" } },
    where: { ...notLeftOn(day), classId },
    with: { person: NAME_PARTS },
  });
}

/** A child finds themselves by number, so whoever has none gets the next. */
export async function numberStudents(input: Parameters<typeof listKeyStudents>[0]) {
  const { classId, db } = input;
  await db.execute(sql`SELECT 1 FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`);

  const students = await listKeyStudents(input);
  const last = Math.max(0, ...students.map(({ number }) => number ?? 0));
  const without = students.filter(({ number }) => number === null);

  for (const [index, { id }] of without.entries()) {
    foundRow(
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.enrollments)
        .set({ number: last + index + 1 })
        .where(eq(tables.enrollments.id, id))
        .returning({ id: tables.enrollments.id }),
    );
  }

  return without.length > 0 ? listKeyStudents(input) : students;
}
