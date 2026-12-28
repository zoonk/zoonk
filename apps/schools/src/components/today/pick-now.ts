import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";

/** The next class shows this long before it starts, since the room fills up first. */
const EARLY_MS = 600_000;
/** How it went is asked while the class packs up. */
const WRAP_UP_MS = 600_000;

export type DayStep = "attendance" | "howItWent" | null;

export type DayNow = {
  /** On now, or next when nothing is. Two at once when two schools gave the same hour. */
  current: TodayMeeting[];
  later: TodayMeeting[];
  /** Over, and nobody said who was there. */
  untaken: TodayMeeting[];
};

/** One class at one hour of one day. */
export function getMeetingKey({ classId, classSubjectId, day, starts }: TodayMeeting): string {
  return `${classId}:${classSubjectId}:${day}:${starts}`;
}

export function overlaps(a: TodayMeeting, b: TodayMeeting): boolean {
  return (
    a.startsAt !== null &&
    a.endsAt !== null &&
    b.startsAt !== null &&
    b.endsAt !== null &&
    a.startsAt < b.endsAt &&
    b.startsAt < a.endsAt
  );
}

function isUntaken({ roll }: TodayMeeting): boolean {
  return roll !== null && roll.taken === null;
}

function getKey({ classId, roll }: TodayMeeting): string {
  return `${classId}:${roll?.slot}`;
}

/** Whether its room is filling up. A class nobody gave a time may be on all day. */
export function hasBegun({ startsAt }: TodayMeeting, now: number): boolean {
  return startsAt === null || Date.parse(startsAt) - EARLY_MS <= now;
}

export function isOver({ endsAt }: TodayMeeting, now: number): boolean {
  return endsAt !== null && Date.parse(endsAt) <= now;
}

/** Which class the clock is at. A class nobody gave a time comes after the ones that have one. */
export function pickNow({ meetings, now }: { meetings: TodayMeeting[]; now: number }): DayNow {
  const timed = meetings.filter(({ startsAt }) => startsAt !== null);
  const untimed = meetings.filter(({ startsAt }) => startsAt === null);
  const over = timed.filter((meeting) => isOver(meeting, now));
  const ahead = timed.filter((meeting) => !over.includes(meeting));

  const on = ahead.filter((meeting) => hasBegun(meeting, now));

  const [next] = ahead;
  // While one class ends, the next one's ten minutes have begun: the one still on comes first.
  const started = on.filter(({ startsAt }) => startsAt !== null && Date.parse(startsAt) <= now);

  const [first = next ?? untimed.find((meeting) => isUntaken(meeting)) ?? untimed[0]] =
    started.length > 0 ? started : on;

  const current = first
    ? [first, ...ahead.filter((meeting) => meeting !== first && overlaps(meeting, first))]
    : [];

  const shown = new Set(current.map((meeting) => getKey(meeting)));

  return {
    current,
    later: [...ahead, ...untimed].filter((meeting) => !current.includes(meeting)),
    untaken: over.filter(
      (meeting, index) =>
        isUntaken(meeting) &&
        !shown.has(getKey(meeting)) &&
        // One roll for the whole day is asked for once, however many of its classes went by.
        over.findIndex((other) => getKey(other) === getKey(meeting)) === index,
    ),
  };
}

export function getStep({ meeting, now }: { meeting: TodayMeeting; now: number }): DayStep {
  if (isUntaken(meeting)) {
    return "attendance";
  }

  const isEnding = meeting.endsAt !== null && Date.parse(meeting.endsAt) - WRAP_UP_MS <= now;
  return meeting.classSubjectId && meeting.state === "planned" && isEnding ? "howItWent" : null;
}
