import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";

/**
 * Who studies at a school on a day. Once next year is open beside this one a child has a place in both, and
 * counts once.
 */
export async function countStudents(
  db: SchoolsDb,
  { now, school }: { now: Date; school: { id: string; timeZone: string } },
): Promise<number> {
  const places = await db.enrollment.findMany({
    distinct: ["personId"],
    select: { person: { select: { mergedIntoId: true } }, personId: true },
    where: { AND: openOn({ now, schools: [school] }), kind: "main" },
  });

  return new Set(places.map(({ person, personId }) => person.mergedIntoId ?? personId)).size;
}

/** The same for work with no person behind it, such as a bill. */
export async function countStudentsNow(schoolId: string): Promise<number> {
  const count = await workInSchool(schoolId, ({ db, school }) =>
    countStudents(db, { now: new Date(), school }),
  );

  return count ?? 0;
}
