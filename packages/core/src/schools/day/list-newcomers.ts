import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SchoolReach } from "../access/reach";
import { toDay } from "./day-date";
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
}: {
  classIds: string[];
  now: Date;
  reach: SchoolReach;
}) {
  if (classIds.length === 0) {
    return [];
  }

  const enrollments = await reach.enrollment.findMany({
    include: { person: true, schoolClass: true },
    orderBy: { startsOn: "asc" },
    where: {
      besideId: null,
      classId: { in: classIds },
      endsOn: null,
      startsOn: {
        gte: new Date(now.getTime() - DAYS_AFTER * MS_PER_DAY),
        lte: new Date(now.getTime() + DAYS_BEFORE * MS_PER_DAY),
      },
    },
  });

  if (enrollments.length === 0) {
    return [];
  }

  const began = await reach.enrollment.groupBy({
    _min: { startsOn: true },
    by: ["classId"],
    where: { classId: { in: [...new Set(enrollments.map(({ classId }) => classId))] } },
  });

  const beganOn = new Map(began.map(({ _min, classId }) => [classId, _min.startsOn]));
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
      startsOn: toDay(startsOn),
    }));
}
