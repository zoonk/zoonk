import "server-only";
import { eq, matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, openOn, pickPlacesNow } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";

type Asked = { now: Date; school: { id: string; timeZone: string } };

/** Where everybody who studies at a school is on a day, each in one class. */
export async function listStudentPlaces(
  db: SchoolsDb,
  { now, school }: Asked,
): Promise<{ classId: string; gradeKey: string; personId: string }[]> {
  const { enrollments, schoolPeople } = tables;

  const places = await db
    .select({
      classId: enrollments.classId,
      endsOn: enrollments.endsOn,
      gradeKey: enrollments.gradeKey,
      mergedIntoId: schoolPeople.mergedIntoId,
      personId: enrollments.personId,
      startsOn: enrollments.startsOn,
    })
    .from(enrollments)
    .innerJoin(schoolPeople, eq(schoolPeople.id, enrollments.personId))
    .where(matching.enrollments({ AND: [openOn({ now, schools: [school] })], kind: "main" }));

  const theirs = places.map(({ mergedIntoId, ...place }) => ({
    ...place,
    personId: mergedIntoId ?? place.personId,
  }));

  return pickPlacesNow(theirs, getSchoolDay({ now, timeZone: school.timeZone }));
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
