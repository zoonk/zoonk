import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, notLeftOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { inClassNow, listClassmates } from "../attendance/expected-students";
import { listRoundTakers } from "../rounds/round-takers";
import { type ReadTest } from "./hold-test";

/** Whom a test is for: everyone the class has now, or the few it names who didn't leave, and may only start tomorrow. */
export async function listWhoTakes({
  db,
  now,
  school,
  test: { row },
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  test: Pick<ReadTest, "row">;
}) {
  const { classId, classSubject, enrollmentIds, id, roundTestId } = row;
  const takers = roundTestId && (await listRoundTakers(db, [id])).get(id);

  return listClassmates({
    db,
    school,
    where:
      enrollmentIds.length > 0
        ? {
            ...notLeftOn(getSchoolDay({ now, timeZone: school.timeZone })),
            classId,
            id: { in: enrollmentIds },
          }
        : {
            ...inClassNow({
              classId,
              now,
              timeZone: school.timeZone,
              year: classSubject.schoolClass.year,
            }),
            ...(takers && { id: { in: [...takers] } }),
          },
  });
}
