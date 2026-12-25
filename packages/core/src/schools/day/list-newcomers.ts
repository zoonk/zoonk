import "server-only";
import { min, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SchoolReach } from "../access/reach";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName } from "./shown-name";

const DAYS_BEFORE = 14;
const DAYS_AFTER = 7;
/** More than this at once is a class being made, not someone new in it. */
const MOST_AT_ONCE = 3;

/**
 * Who joins a class that already began, from two weeks before until someone sits beside them, or a week
 * goes by.
 */
export async function listNewcomers({
  classIds,
  now,
  reach,
  schools,
}: {
  classIds: string[];
  now: Date;
  reach: SchoolReach;
  schools: readonly SchoolFacts[];
}) {
  if (classIds.length === 0) {
    return [];
  }

  const joining = await reach.enrollments.findMany({
    orderBy: { startsOn: "asc" },
    where: {
      besideId: { isNull: true },
      classId: { in: classIds },
      startsOn: {
        gte: new Date(now.getTime() - DAYS_AFTER * MS_PER_DAY),
        lte: new Date(now.getTime() + DAYS_BEFORE * MS_PER_DAY),
      },
    },
    with: { person: true, schoolClass: true },
  });

  const dayOf = new Map(
    schools.map(({ id, timeZone }) => [id, getSchoolDay({ now, timeZone }).getTime()]),
  );

  // One who only comes for some weeks is new too. One who already went on, or never came, isn't.
  const enrollments = joining.filter(
    ({ endsOn, schoolId, startsOn }) =>
      endsOn === null || endsOn.getTime() >= Math.max(startsOn.getTime(), dayOf.get(schoolId) ?? 0),
  );

  if (enrollments.length === 0) {
    return [];
  }

  const ofClass = tables.enrollments.classId;

  const began = await reach.enrollments
    .select(
      { classId: ofClass, startsOn: min(tables.enrollments.startsOn) },
      { classId: { in: [...new Set(enrollments.map(({ classId }) => classId))] } },
    )
    .groupBy(ofClass);

  const beganOn = new Map(began.map(({ classId, startsOn }) => [classId, startsOn]));
  const byClass = Map.groupBy(enrollments, ({ classId }) => classId);

  return enrollments
    .filter(({ classId, startsOn }) => {
      const first = beganOn.get(classId);
      return first && first < startsOn && (byClass.get(classId)?.length ?? 0) <= MOST_AT_ONCE;
    })
    .map(({ classId, id, person, schoolClass, startsOn }) => ({
      classId,
      className: schoolClass.name,
      enrollmentId: id,
      name: getFullName(person),
      startsOn: toIsoDay(startsOn),
    }));
}
