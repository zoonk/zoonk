import "server-only";
import { foundRow } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { inClassNow } from "../attendance/expected-students";
import { yearRulesSchema } from "../places/year-schema";

/** The class something is given to, with its students now and how old each grade's are. */
export async function readClassToGive({
  classId,
  db,
  now,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
}) {
  const { year, ...schoolClass } = foundRow(
    await db.query.schoolClasses.findFirst({ where: { id: classId }, with: { year: true } }),
  );

  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const rules = yearRulesSchema.parse(year.rules);

  const grades = rules.stages.flatMap((stage) => stage.grades);
  const ages = new Map(grades.map(({ age, key }) => [key, age ?? null]));

  return {
    ageOf: (gradeKey: string) => ages.get(gradeKey) ?? null,
    enrollments: await db.query.enrollments.findMany({
      where: inClassNow({ classId, now, timeZone: school.timeZone, year }),
    }),
    /** The ones this class has students of. */
    grades: grades.filter(({ key }) => schoolClass.gradeKeys.includes(key)),
    isYearOpen: year.state === "open",
    rules,
    schoolClass,
    today: toIsoDay(day),
    yearEnds: year.endsOn,
  };
}

export type ClassToGive = Awaited<ReturnType<typeof readClassToGive>>;

/**
 * The students it's for, or nobody when one of them isn't in the class today. The whole class is an empty
 * list, so whoever joins tomorrow gets it too.
 */
export function pickReceivers({
  enrollmentIds,
  given: { ageOf, enrollments },
}: {
  enrollmentIds: readonly string[];
  given: ClassToGive;
}): { age: number | null; id: string }[] | null {
  const chosen = new Set(enrollmentIds);
  const receivers = enrollments.filter(({ id }) => chosen.size === 0 || chosen.has(id));

  if (receivers.length === 0 || (chosen.size > 0 && receivers.length !== chosen.size)) {
    return null;
  }

  return receivers.map(({ gradeKey, id }) => ({ age: ageOf(gradeKey), id }));
}

/** The youngest of the class today, whom one test for all of it must suit. Null when someone's age isn't known. */
export function getYoungestInClass({ ageOf, enrollments }: ClassToGive): number | null {
  const ages = enrollments.map(({ gradeKey }) => ageOf(gradeKey));
  const known = ages.filter((age) => age !== null);
  return ages.length > 0 && known.length === ages.length ? Math.min(...known) : null;
}
