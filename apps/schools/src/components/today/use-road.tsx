import { showShortDay } from "@/lib/school-clock";
import { getClassPath, getPlanPath, getRollPath } from "@/lib/school-paths";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type RoadStop } from "../look/day-road";
import { SubjectPicture } from "../look/picture";
import { getLessonPath } from "./lesson-path";
import { type DayNow, getMeetingKey, hasBegun, isOver, isUntaken } from "./pick-now";

type TaughtClass = Today["classes"][number];
type NextTime = TaughtClass["next"];

function getState({
  current,
  meeting,
  now,
}: {
  current: readonly TodayMeeting[];
  meeting: TodayMeeting;
  now: number;
}): RoadStop["state"] {
  const isCurrent = current.includes(meeting);

  if (isCurrent && meeting.starts !== null && hasBegun(meeting, now) && !isOver(meeting, now)) {
    return "now";
  }

  // With no hour the day says nothing of a class but that its attendance was taken.
  if (meeting.starts === null) {
    return meeting.roll?.taken ? "done" : "plain";
  }

  // The one before the class that's on may still be packing up.
  if (isOver(meeting, now) || (!isCurrent && Date.parse(meeting.startsAt ?? "") <= now)) {
    return isUntaken(meeting) ? "untaken" : "done";
  }

  return "plain";
}

/** By when each is, and those with no time after, in the order they came. */
function bySoonest(a: { next: NextTime }, b: { next: NextTime }): number {
  return (a.next?.startsAt ?? "9999").localeCompare(b.next?.startsAt ?? "9999");
}

/** Today's classes in order, then the others with their next day. Whoever has one class sees its subjects. */
export function useRoad({
  coming,
  crestOf,
  day: { current },
  dayAt,
  isKept,
  meetings,
  now,
  today: { classes },
}: {
  coming: readonly ComingLesson[];
  crestOf: (one: { schoolId: string }) => Today["schools"][number] | null;
  day: Pick<DayNow, "current">;
  dayAt: (schoolId: string) => string;
  /** Drawn from what this phone kept, so attendance is all there is to open. */
  isKept: boolean;
  meetings: readonly TodayMeeting[];
  now: number;
  today: Pick<Today, "classes">;
}): RoadStop[] {
  const t = useExtracted();
  const locale = useAppLocale();

  const [only] = classes.length === 1 ? classes.filter(({ subjects }) => subjects.length > 1) : [];

  // A class whose subjects have no hours meets once a day, and that once is all of them.
  const allDay = meetings.some(({ classSubjectId }) => classSubjectId === null)
    ? (only?.subjects.filter(({ next }) => next === null) ?? [])
    : [];

  const met = new Set([
    ...meetings.map((one) => (only ? one.classSubjectId : one.classId)),
    ...allDay.map(({ classSubjectId }) => classSubjectId),
  ]);

  const showDay = ({ next, schoolId }: { next: NextTime; schoolId: string }) =>
    next && showShortDay({ day: next.day, locale, today: dayAt(schoolId) });

  const findLesson = ({ classSubjectId, day, sessionSlot }: TodayMeeting) =>
    coming.find(
      (one) =>
        one.classSubjectId === classSubjectId &&
        one.time?.day === day &&
        one.time.slot === sessionSlot,
    );

  const getHref = (meeting: TodayMeeting): string => {
    const { classId, day, plans, roll } = meeting;
    const [plan] = plans;

    if (isKept && roll) {
      return getRollPath({ classId, day, slot: roll.slot });
    }

    if (!only) {
      return getClassPath(classId);
    }

    if (plan) {
      return getPlanPath(plan.id);
    }

    const lesson = findLesson(meeting);
    return lesson ? getLessonPath(lesson) : getClassPath(classId);
  };

  const nowWord = t({ description: "Under the class that's on.", message: "now" });

  const nameOf = ({ className, languages, subjectKey, subjectName }: TodayMeeting) =>
    only && subjectName
      ? {
          name: readName({ language: locale, languages, name: subjectName }),
          picture: <SubjectPicture languages={languages} subjectKey={subjectKey} />,
        }
      : { name: className };

  const timed = only ? meetings.filter(({ classSubjectId }) => classSubjectId !== null) : meetings;

  const todays = timed.map((meeting): RoadStop => {
    const state = getState({ current, meeting, now });

    return {
      ...nameOf(meeting),
      crest: crestOf(meeting),
      href: getHref(meeting),
      key: getMeetingKey(meeting),
      state,
      when:
        state === "now"
          ? nowWord
          : meeting.starts && formatClockTime({ locale, time: meeting.starts }),
    };
  });

  const languages = meetings[0]?.languages ?? coming[0]?.languages ?? [];

  const toSubjectStop = ({
    classSubjectId,
    next,
    subjectKey,
    subjectName,
  }: TaughtClass["subjects"][number]): RoadStop => {
    const lesson = coming.find((one) => one.classSubjectId === classSubjectId);

    return {
      href: lesson ? getLessonPath(lesson) : getClassPath(only?.classId ?? ""),
      isLater: next !== null,
      key: classSubjectId,
      name: readName({ language: locale, languages, name: subjectName }),
      picture: <SubjectPicture languages={languages} subjectKey={subjectKey} />,
      when: only && showDay({ next, schoolId: only.schoolId }),
    };
  };

  const others = only
    ? only.subjects
        .filter(({ classSubjectId }) => !met.has(classSubjectId))
        .toSorted(bySoonest)
        .map((subject) => toSubjectStop(subject))
    : classes
        .filter(({ classId }) => !met.has(classId))
        .map(({ classId, className, next, schoolId }): RoadStop => ({
          crest: crestOf({ schoolId }),
          href: getClassPath(classId),
          isLater: true,
          key: classId,
          name: className,
          when: showDay({ next, schoolId }),
        }));

  return isKept
    ? todays
    : [...todays, ...allDay.map((subject) => toSubjectStop(subject)), ...others];
}
