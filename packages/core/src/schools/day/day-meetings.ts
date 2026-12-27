import { addIsoDays } from "@zoonk/utils/calendar-day";
import { getTaken } from "../attendance/roll-slots";
import { byClassName } from "../classes/class-order";
import { toMinutes } from "../day/clock-time";
import { type Localized } from "../places/place-schema";
import { listMeetings } from "./class-meets";
import { getMainGrade, makeCalendars } from "./read-class";
import { toInstant } from "./school-time";
import { type TaughtSubject } from "./taught-subjects";

/** How far ahead the next class is looked for: past a week off, not past a holiday in the middle of a year. */
const DAYS_AHEAD = 14;
const NOON = "12:00";
/** After every real moment. */
const LAST = "9999";

type DayMeeting = {
  classId: string;
  className: string;
  /** Null when nobody gave this class a timetable and it has several subjects. */
  classSubjectId: string | null;
  day: string;
  ends: string | null;
  endsAt: string | null;
  languages: string[];
  /** Null for someone who doesn't take attendance here. */
  rollSlot: number | null;
  schoolId: string;
  /** Which of its subject's classes of the day it is, from 1. */
  sessionSlot: number;
  starts: string | null;
  startsAt: string | null;
  subjectKey: string | null;
  subjectName: Localized | null;
};

function getRollSlot({
  starts,
  taught: { gradeKeys, mayTake, place, rules },
}: {
  starts: string | null;
  taught: TaughtSubject;
}): number | null {
  if (!mayTake) {
    return null;
  }

  const { every, sessionsADay } = getTaken({ grade: getMainGrade({ gradeKeys }), rules });

  if (every === "lesson") {
    return starts === null ? place : toMinutes(starts);
  }

  return every === "session" && sessionsADay > 1 && starts !== null && starts >= NOON ? 2 : 1;
}

/**
 * A class with no timetable shows once, whatever it studies. Beside a subject that has its hour, the ones that
 * don't are only in the week.
 */
function joinUntimed(meetings: DayMeeting[]): DayMeeting[] {
  const untimed = Map.groupBy(
    meetings.filter(({ starts }) => starts === null),
    ({ classId }) => classId,
  );

  return [
    ...meetings.filter(({ starts }) => starts !== null),
    ...[...untimed.values()].flatMap((own) => {
      const [first, ...rest] = own;
      const isByLesson = new Set(own.map(({ rollSlot }) => rollSlot)).size > 1;

      if (!first || rest.length === 0 || isByLesson) {
        return own;
      }

      if (meetings.some(({ classId, starts }) => starts !== null && classId === first.classId)) {
        return [];
      }

      return [{ ...first, classSubjectId: null, subjectKey: null, subjectName: null }];
    }),
  ];
}

/** The classes of a day, first to last. The ones without a time come at the end. */
export function makeDayMeetings(taught: readonly TaughtSubject[]) {
  const calendarOf = makeCalendars();

  const listOn = (dayOf: (schoolId: string) => string): DayMeeting[] =>
    joinUntimed(
      taught.flatMap((one): DayMeeting[] => {
        const { className, gradeKeys, rules, school, subject, yearId } = one;
        const day = dayOf(school.id);
        const calendar = calendarOf({ grade: getMainGrade({ gradeKeys }), rules, yearId });
        const name = rules.subjects.find(({ key }) => key === subject.subjectKey)?.name ?? null;

        return listMeetings({ calendar, date: day, meets: subject.meets, rules }).map(
          ({ ends, starts }, order) => ({
            classId: subject.classId,
            className,
            classSubjectId: subject.id,
            day,
            ends,
            endsAt:
              ends === null
                ? null
                : toInstant({ day, time: ends, timeZone: school.timeZone }).toISOString(),
            languages: rules.languages,
            rollSlot: getRollSlot({ starts, taught: one }),
            schoolId: school.id,
            sessionSlot: order + 1,
            starts,
            startsAt:
              starts === null
                ? null
                : toInstant({ day, time: starts, timeZone: school.timeZone }).toISOString(),
            subjectKey: subject.subjectKey,
            subjectName: name,
          }),
        );
      }),
    ).toSorted(
      (a, b) =>
        (a.startsAt ?? LAST).localeCompare(b.startsAt ?? LAST) ||
        byClassName(a.className, b.className),
    );

  const listAfter = (dayOf: (schoolId: string) => string): DayMeeting | null =>
    Array.from({ length: DAYS_AHEAD }, (_, index) => index + 1)
      .values()
      .map((days) => listOn((schoolId) => addIsoDays({ day: dayOf(schoolId), days })))
      .find((meetings) => meetings.length > 0)?.[0] ?? null;

  return {
    /** The first class of the next day with any, or of a year that hasn't begun. */
    listNext: (dayOf: (schoolId: string) => string): DayMeeting | null => {
      const [starts] = taught
        .filter(({ rules, school }) => rules.starts > dayOf(school.id))
        .map(({ rules }) => rules.starts)
        .toSorted();

      return (
        listAfter(dayOf) ?? (starts ? listAfter(() => addIsoDays({ day: starts, days: -1 })) : null)
      );
    },
    listOn,
  };
}
