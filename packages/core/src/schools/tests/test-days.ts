import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { listMeetings } from "../day/class-meets";
import { toInstant } from "../day/school-time";
import { buildCalendar } from "../places/calendar";
import { type ClassToGive } from "../work/given-to";
import { type ReadTest } from "./hold-test";
import { type TestRules, readTestRules } from "./test-rules";

const DAY_ENDS = "23:59";

/** When a test closes on its last day: at its hour, or once the day is over. */
export function toClosing({
  day,
  ends,
  timeZone,
}: {
  day: string;
  ends: string | null;
  timeZone: string;
}): Date {
  return toInstant({ day, time: ends ?? DAY_ENDS, timeZone });
}

/** The latest a class's own copy of a test many classes take may close. After it, its answers are out. */
export function findLatestClosing({
  rules: { window },
  timeZone,
}: {
  rules: Pick<TestRules, "window">;
  timeZone: string;
}): Date | null {
  return window && toClosing({ day: window.lastDay, ends: null, timeZone });
}

/**
 * The days a test could be on: the first is today, or when whoever takes it alone comes, and the next is when
 * the subject has class after that. Never today, since paper is printed ahead.
 */
export async function findTestDays({
  db,
  given: { rules, schoolClass, today },
  row: { classSubject, enrollmentIds, rules: testRules },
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
  const { window } = readTestRules(testRules);
  const from = [today, ...starts, ...(window ? [window.firstDay] : [])];
  const firstDay = from.toSorted().at(-1) ?? today;
  const calendar = buildCalendar({ grade: schoolClass.gradeKeys[0] ?? "", rules });

  const next = calendar.find(
    ({ date }) =>
      date > today &&
      date >= firstDay &&
      (!window || date <= window.lastDay) &&
      listMeetings({ calendar, date, meets: classSubject.meets, rules }).length > 0,
  );

  return { firstDay, nextDay: next?.date ?? null };
}
