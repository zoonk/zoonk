import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { inClassOn } from "../attendance/expected-students";
import { toDay } from "../day/day-date";
import { yearRulesSchema } from "../places/year-schema";

/** The class something is given to, with its students today and how old each grade's are. */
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
  const { year, ...schoolClass } = await db.schoolClass.findUniqueOrThrow({
    include: { year: true },
    where: { id: classId },
  });

  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const rules = yearRulesSchema.parse(year.rules);

  const ages = new Map(
    rules.stages.flatMap((stage) => stage.grades).map(({ age, key }) => [key, age ?? null]),
  );

  return {
    ageOf: (gradeKey: string) => ages.get(gradeKey) ?? null,
    enrollments: await db.enrollment.findMany({ where: inClassOn({ classId, day }) }),
    isYearOpen: year.state === "open",
    rules,
    schoolClass,
    today: toDay(day),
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
}): { youngest: number | null } | null {
  const chosen = new Set(enrollmentIds);
  const receivers = enrollments.filter(({ id }) => chosen.size === 0 || chosen.has(id));

  if (receivers.length === 0 || (chosen.size > 0 && receivers.length !== chosen.size)) {
    return null;
  }

  const ages = receivers.map(({ gradeKey }) => ageOf(gradeKey));
  const known = ages.filter((age) => age !== null);
  return { youngest: known.length === ages.length ? Math.min(...known) : null };
}
