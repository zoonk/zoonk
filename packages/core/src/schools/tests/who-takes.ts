import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, notLeftOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { inClassNow, listClassmates } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { listRoundTakers } from "../rounds/round-takers";
import { type ReadTest } from "./hold-test";

export const takersSchema = z.array(
  z.object({ enrollmentId: z.string(), name: shownNameSchema, personId: z.string() }),
);

type WhoTakes<Needs extends keyof ReadTest> = {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  test: Pick<ReadTest, Needs>;
};

/** Whom a test is for: everyone the class has now, or the few it names who didn't leave, and may only start tomorrow. */
export async function listWhoTakes({ db, now, school, test: { row } }: WhoTakes<"row">) {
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

/**
 * Everybody its teacher may still pick from. Null once it's given, for an office's, and for a class's first test, which
 * is everybody's: whoever comes after it gets their own.
 */
export async function listWhoCanTake({
  db,
  now,
  school,
  test: { isGiven, row, rules },
}: WhoTakes<"isGiven" | "row" | "rules">) {
  return isGiven || rules.isFirst || rules.round
    ? null
    : listWhoTakes({ db, now, school, test: { row: { ...row, enrollmentIds: [] } } });
}
