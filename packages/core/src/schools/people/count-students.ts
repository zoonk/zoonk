import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";

type Asked = { now: Date; school: { id: string; timeZone: string } };

/**
 * Where everybody who studies at a school is on a day. Once next year is open beside this one a child has a
 * place in both, so count `personId`, never places.
 */
export async function listStudentPlaces(
  db: Pick<SchoolsDb, "enrollment">,
  { now, school }: Asked,
): Promise<{ classId: string; gradeKey: string; personId: string }[]> {
  const places = await db.enrollment.findMany({
    distinct: ["personId", "classId"],
    select: {
      classId: true,
      gradeKey: true,
      person: { select: { mergedIntoId: true } },
      personId: true,
    },
    where: { AND: openOn({ now, schools: [school] }), kind: "main" },
  });

  return places.map(({ classId, gradeKey, person, personId }) => ({
    classId,
    gradeKey,
    personId: person.mergedIntoId ?? personId,
  }));
}

/** Who studies at a school on a day, each once. */
export async function countStudents(db: SchoolsDb, asked: Asked): Promise<number> {
  const places = await listStudentPlaces(db, asked);
  return new Set(places.map(({ personId }) => personId)).size;
}

/** The same for work with no person behind it, such as a bill. */
export async function countStudentsNow(schoolId: string): Promise<number> {
  const count = await workInSchool(schoolId, ({ db, school }) =>
    countStudents(db, { now: new Date(), school }),
  );

  return count ?? 0;
}
