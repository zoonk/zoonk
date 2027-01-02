import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, openOn, pickPlacesNow } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";

type Asked = { now: Date; school: { id: string; timeZone: string } };

/** Where everybody who studies at a school is on a day, each in one class. */
export async function listStudentPlaces(
  db: SchoolsDb,
  { now, school }: Asked,
): Promise<{ classId: string; gradeKey: string; personId: string }[]> {
  const places = await db.query.enrollments.findMany({
    columns: { classId: true, endsOn: true, gradeKey: true, personId: true, startsOn: true },
    where: { AND: [openOn({ now, schools: [school] })], kind: "main" },
  });

  return pickPlacesNow(places, getSchoolDay({ now, timeZone: school.timeZone }));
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
