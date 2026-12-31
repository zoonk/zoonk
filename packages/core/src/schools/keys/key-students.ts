import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, notLeftOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { NAME_PARTS } from "../day/shown-name";

export const MOST_WRONG_TRIES = 5;

const OWN_EMAILS = { studentEmails: { columns: { address: true, id: true } } } as const;

/** Everyone in a class today or soon, so a card is ready before a child's first day, or as its year ended. */
export async function listKeyStudents({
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

  const students = await db.query.enrollments.findMany({
    columns: { gradeKey: true, id: true, number: true, personId: true },
    // Whoever has no number comes last.
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { number: "asc", person: { searchName: "asc" } },
    where: { ...notLeftOn(day), classId },
    with: {
      person: {
        ...NAME_PARTS,
        with: { ...OWN_EMAILS, merged: { columns: { id: true }, with: OWN_EMAILS } },
      },
    },
  });

  return students.map(({ person: { merged, studentEmails, ...person }, ...student }) => ({
    ...student,
    /** On another record that turned out to be theirs too. */
    emails: [studentEmails, ...merged.map((other) => other.studentEmails)].flat(),
    person,
  }));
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
