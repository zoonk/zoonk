import { addIsoDays } from "@zoonk/utils/calendar-day";
import { listMeetings } from "./class-meets";
import { MOST_AHEAD } from "./most-ahead";
import { getMainGrade, makeCalendars } from "./read-class";
import { toInstant } from "./school-time";
import { type TaughtSubject, sortTaught } from "./taught-subjects";

type NextTime = { day: string; starts: string; startsAt: string };

/** After every real moment. */
const LAST = "9999";

function findNextTime({
  calendarOf,
  now,
  one: { gradeKeys, rules, school, subject, yearId },
  today,
}: {
  calendarOf: ReturnType<typeof makeCalendars>;
  now: Date;
  one: TaughtSubject;
  today: string;
}): NextTime | null {
  const calendar = calendarOf({ grade: getMainGrade({ gradeKeys }), rules, yearId });
  const from = rules.starts > today ? rules.starts : today;
  const { timeZone } = school;

  return (
    Array.from({ length: MOST_AHEAD + 1 }, (_, days) => addIsoDays({ day: from, days }))
      .values()
      .flatMap((day) =>
        listMeetings({ calendar, date: day, meets: subject.meets, rules }).flatMap(
          ({ ends, starts }) =>
            starts !== null && toInstant({ day, time: ends, timeZone }) > now
              ? [
                  {
                    day,
                    starts,
                    startsAt: toInstant({ day, time: starts, timeZone }).toISOString(),
                  },
                ]
              : [],
        ),
      )
      .next().value ?? null
  );
}

function bySoonest(a: { next: NextTime | null }, b: { next: NextTime | null }): number {
  return (a.next?.startsAt ?? LAST).localeCompare(b.next?.startsAt ?? LAST);
}

/**
 * Every class somebody teaches with the next time it meets, the soonest first, and the ones nobody gave an hour in the
 * school's order at the end. Each has its subjects of theirs the same way.
 */
export function listNextTimes({
  dayOf,
  now,
  taught,
}: {
  dayOf: (schoolId: string) => string;
  now: Date;
  taught: readonly TaughtSubject[];
}) {
  const calendarOf = makeCalendars();
  const byClass = Map.groupBy(sortTaught(taught), ({ subject }) => subject.classId);

  return [...byClass]
    .flatMap(([classId, own]) => {
      const [first] = own;

      const subjects = own
        .map((one) => ({
          classSubjectId: one.subject.id,
          next: findNextTime({ calendarOf, now, one, today: dayOf(one.school.id) }),
          subjectKey: one.subject.subjectKey,
          subjectName: one.rules.subjects.find(({ key }) => key === one.subject.subjectKey)
            ?.name ?? { en: one.subject.subjectKey },
        }))
        .toSorted(bySoonest);

      return first
        ? [
            {
              classId,
              className: first.className,
              next: subjects[0]?.next ?? null,
              schoolId: first.school.id,
              subjects,
            },
          ]
        : [];
    })
    .toSorted(bySoonest);
}
