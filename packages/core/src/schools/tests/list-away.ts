import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { AWAY_MEANINGS } from "../attendance/away";
import { type ReadTest } from "./hold-test";

/**
 * Whoever wasn't at school on its day. One for any day never says who missed it: when it was written isn't when
 * the class took it. Over several days, whoever missed one of them had the others.
 */
export async function listAway({
  classId,
  db,
  school: { timeZone },
  test: { row, rules },
}: {
  classId: string;
  db: SchoolsDb;
  school: Pick<SchoolFacts, "timeZone">;
  test: ReadTest;
}): Promise<Set<string>> {
  const { opensAt } = row;

  if (!opensAt || rules.isOverDays) {
    return new Set();
  }

  const away = await db.query.attendanceMarks.findMany({
    columns: { enrollmentId: true },
    where: {
      classId,
      meaning: { in: [...AWAY_MEANINGS] },
      roll: { day: { eq: getSchoolDay({ now: opensAt, timeZone }) } },
    },
  });

  return new Set(away.map(({ enrollmentId }) => enrollmentId));
}
