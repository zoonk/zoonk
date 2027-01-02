import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { isClassOver } from "@zoonk/core/schools/day/school-time";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";

/** The next class shows this long before it starts, since the room fills up first. */
const EARLY_MS = 600_000;
/** Whether they finished is asked while the class packs up. */
const WRAP_UP_MS = 600_000;

/** `ready` is a class still to come, whose plan is all there is to open. */
export type DayStep = "attendance" | "finish" | "ready" | "start";

export type DayNow = {
  /** On now, or next when nothing is. Two at once when two schools gave the same hour. */
  current: TodayMeeting[];
  later: TodayMeeting[];
  /** Over with their attendance taken, and nobody said whether they finished. */
  unsaid: TodayMeeting[];
  /** Over, and nobody said who was there. */
  untaken: TodayMeeting[];
};

/** One class at one hour of one day. */
export function getMeetingKey({ classId, classSubjectId, day, starts }: TodayMeeting): string {
  return `${classId}:${classSubjectId}:${day}:${starts}`;
}

function overlaps(a: TodayMeeting, b: TodayMeeting): boolean {
  return (
    a.startsAt !== null &&
    a.endsAt !== null &&
    b.startsAt !== null &&
    b.endsAt !== null &&
    a.startsAt < b.endsAt &&
    b.startsAt < a.endsAt
  );
}

export function isUntaken({ roll }: TodayMeeting): boolean {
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

/** Nobody asks how a class with nothing planned went once it's over. */
function isUnsaid(meeting: TodayMeeting): boolean {
  return (
    meeting.classSubjectId !== null &&
    meeting.state === "planned" &&
    meeting.plans.length > 0 &&
    !isUntaken(meeting)
  );
}

/** Its attendance and how it went are both in the diary, so nothing of it is left to do. */
function isSaid(meeting: TodayMeeting): boolean {
  return meeting.state !== "planned" && !isUntaken(meeting);
}

/** Which class the clock is at. A class nobody gave a time comes after the ones that have one. */
export function pickNow({ meetings, now }: { meetings: TodayMeeting[]; now: number }): DayNow {
  const timed = meetings.filter(({ startsAt }) => startsAt !== null);
  const untimed = meetings.filter(({ startsAt }) => startsAt === null);
  const over = timed.filter((meeting) => isOver(meeting, now) || isSaid(meeting));
  const ahead = timed.filter((meeting) => !over.includes(meeting));

  const on = ahead.filter((meeting) => hasBegun(meeting, now));

  const [next] = ahead;
  // Once the next class's ten minutes begin it's the one to get ready for, unless the one still on owes its attendance.
  const started = on.filter(({ startsAt }) => startsAt !== null && Date.parse(startsAt) <= now);
  const coming = on.filter((meeting) => !started.includes(meeting));

  const left = untimed.filter((meeting) => !isSaid(meeting));

  const [first = next ?? left.find((meeting) => isUntaken(meeting)) ?? left[0]] = [
    ...started.filter((meeting) => isUntaken(meeting) || coming.length === 0),
    ...coming,
  ];

  const current = first
    ? [first, ...ahead.filter((meeting) => meeting !== first && overlaps(meeting, first))]
    : [];

  const shown = new Set(current.map((meeting) => getKey(meeting)));

  return {
    current,
    later: [...ahead, ...untimed].filter((meeting) => !current.includes(meeting)),
    unsaid: [...over, ...started].filter(
      (meeting) => !current.includes(meeting) && isUnsaid(meeting),
    ),
    untaken: over.filter(
      (meeting, index) =>
        isUntaken(meeting) &&
        !shown.has(getKey(meeting)) &&
        // One roll for the whole day is asked for once, however many of its classes went by.
        over.findIndex((other) => getKey(other) === getKey(meeting)) === index,
    ),
  };
}

export type NextClass =
  | { is: "class"; isOwed: boolean; meeting: TodayMeeting }
  | { is: "next"; coming: ComingLesson };

export function pickNext({
  coming,
  day: {
    current: [current],
    untaken: [owed],
  },
  meetings,
  now,
  schools,
}: {
  coming: readonly ComingLesson[];
  day: DayNow;
  meetings: readonly TodayMeeting[];
  now: number;
  schools: readonly { id: string; timeZone: string }[];
}): NextClass | null {
  if (owed && !(current && hasBegun(current, now))) {
    return { is: "class", isOwed: true, meeting: owed };
  }

  if (current) {
    return { is: "class", isOwed: false, meeting: current };
  }

  const next = coming.find(({ classId, classSubjectId, schoolId, time }) => {
    const school = schools.find(({ id }) => id === schoolId);

    if (
      !time ||
      !school ||
      time.isOver ||
      isClassOver({ ...time, now: new Date(now), timeZone: school.timeZone })
    ) {
      return false;
    }

    return !meetings.some(
      (one) =>
        one.classId === classId &&
        one.day === time.day &&
        (one.classSubjectId === null ||
          (one.classSubjectId === classSubjectId && one.sessionSlot === time.slot)),
    );
  });

  return next ? { coming: next, is: "next" } : null;
}

export function getStep({ meeting, now }: { meeting: TodayMeeting; now: number }): DayStep {
  if (!hasBegun(meeting, now)) {
    return "ready";
  }

  if (isUntaken(meeting)) {
    return "attendance";
  }

  const isEnding = meeting.endsAt !== null && Date.parse(meeting.endsAt) - WRAP_UP_MS <= now;
  return meeting.classSubjectId && meeting.state === "planned" && isEnding ? "finish" : "start";
}
