import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { listMeetings } from "../day/class-meets";
import { buildCalendar } from "../places/calendar";
import { type ClassToGive } from "../work/given-to";
import { type ReadTest } from "./hold-test";

/**
 * The days a test could be on: the first is today, or when whoever takes it alone comes, and the next is when
 * the subject has class after that. Never today, since paper is printed ahead.
 */
export async function findTestDays({
  db,
  given: { rules, schoolClass, today },
  row: { classSubject, enrollmentIds },
}: {
  db: SchoolsDb;
  given: ClassToGive;
  row: ReadTest["row"];
}): Promise<{ firstDay: string; nextDay: string | null }> {
  const coming =
    enrollmentIds.length > 0
      ? await db.query.enrollments.findMany({
          columns: { startsOn: true },
          where: { id: { in: enrollmentIds } },
        })
      : [];

  const starts = coming.map(({ startsOn }) => toIsoDay(startsOn));
  const firstDay = [today, ...starts].toSorted().at(-1) ?? today;
  const calendar = buildCalendar({ grade: schoolClass.gradeKeys[0] ?? "", rules });

  const next = calendar.find(
    ({ date }) =>
      date > today &&
      date >= firstDay &&
      listMeetings({ calendar, date, meets: classSubject.meets, rules }).length > 0,
  );

  return { firstDay, nextDay: next?.date ?? null };
}
