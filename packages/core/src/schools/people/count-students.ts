import "server-only";
import { eq, matching, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";

type Asked = { now: Date; school: { id: string; timeZone: string } };

/**
 * Where everybody who studies at a school is on a day. Once next year is open beside this one a child has a
 * place in both, so count `personId`, never places.
 */
export async function listStudentPlaces(
  db: SchoolsDb,
  { now, school }: Asked,
): Promise<{ classId: string; gradeKey: string; personId: string }[]> {
  const { enrollments, schoolPeople } = tables;

  const places = await db
    .selectDistinctOn([enrollments.personId, enrollments.classId], {
      classId: enrollments.classId,
      gradeKey: enrollments.gradeKey,
      mergedIntoId: schoolPeople.mergedIntoId,
      personId: enrollments.personId,
    })
    .from(enrollments)
    .innerJoin(schoolPeople, eq(schoolPeople.id, enrollments.personId))
    .where(matching.enrollments({ AND: [openOn({ now, schools: [school] })], kind: "main" }))
    .orderBy(enrollments.personId, enrollments.classId, enrollments.id);

  return places.map(({ classId, gradeKey, mergedIntoId, personId }) => ({
    classId,
    gradeKey,
    personId: mergedIntoId ?? personId,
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
