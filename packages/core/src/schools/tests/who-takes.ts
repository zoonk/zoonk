import "server-only";
import { type Assignment } from "@zoonk/db";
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

/** The few places a test is for, by id: the ones it names, or its own grade's in a test for many classes. */
export async function findTakers(
  db: SchoolsDb,
  { enrollmentIds, id, roundTestId }: Pick<Assignment, "enrollmentIds" | "id" | "roundTestId">,
): Promise<ReadonlySet<string> | null> {
  if (enrollmentIds.length > 0) {
    return new Set(enrollmentIds);
  }

  // Null is the whole class.
  return roundTestId ? ((await listRoundTakers(db, [id])).get(id) ?? new Set()) : null;
}

/** Whom a test is for: everyone the class has now, or the few it names who didn't leave, and may only start tomorrow. */
export async function listWhoTakes({ db, now, school, test: { row } }: WhoTakes<"row">) {
  const { classId, classSubject, enrollmentIds } = row;
  const takers = await findTakers(db, row);

  return listClassmates({
    db,
    school,
    where:
      takers && enrollmentIds.length > 0
        ? {
            ...notLeftOn(getSchoolDay({ now, timeZone: school.timeZone })),
            classId,
            id: { in: [...takers] },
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
