"use client";

import { pickToday, showNearDay } from "@/lib/school-clock";
import { getClassPath, getRollPath } from "@/lib/school-paths";
import { usePhoneRolls } from "@/offline/use-phone-rolls";
import { isSameRoll } from "@/offline/waiting-rolls";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { type PlanNews } from "@zoonk/core/schools/teaching/plan-news";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { formatClockTime } from "@zoonk/utils/date-format";
import { getTimeZoneOffsetName } from "@zoonk/utils/time-zone";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SavedOnPhone } from "../attendance/saved-on-phone";
import { SchoolCrest } from "../class/school-crest";
import { AlsoWaiting } from "./also-waiting";
import { ClassCard, NextClassCard } from "./class-card";
import { ComingLessons } from "./coming-lessons";
import { nameLessons } from "./lesson-names";
import { LessonRow } from "./lesson-row";
import {
  type DayNow,
  getMeetingKey,
  getStep,
  hasBegun,
  isOver,
  overlaps,
  pickNow,
} from "./pick-now";
import { useNow } from "./use-now";
import { useRoundTestLines } from "./use-round-test-lines";
import { type WaitingLine, type WaitingSchool, useWaitingLines } from "./use-waiting-lines";
import { WaitingCard } from "./waiting-card";

type School = Today["schools"][number];

const NOTHING: readonly never[] = [];
const NO_SCHOOLS: readonly WaitingSchool[] = [];

/** The day with what this phone took since it was read, sent or not. */
function useOwnRolls(meetings: TodayMeeting[]): TodayMeeting[] {
  const { settled, waiting } = usePhoneRolls();

  return meetings.map((meeting) => {
    const { roll } = meeting;

    if (!roll) {
      return meeting;
    }

    const place = { classId: meeting.classId, day: meeting.day, slot: roll.slot };

    const own =
      waiting.find(({ input }) => isSameRoll(input, place)) ??
      settled.find((one) => isSameRoll(one, place));

    return own ? { ...meeting, roll: { ...roll, taken: { here: own.here, of: own.of } } } : meeting;
  });
}

/** "GMT-4", and only when the day's schools don't keep the same time. */
function getClockNames({ asOf, schools }: Today): Partial<Record<string, string>> {
  const date = new Date(asOf);

  const names = schools.map(
    ({ id, timeZone }) => [id, getTimeZoneOffsetName({ date, timeZone })] as const,
  );

  return new Set(names.map(([, name]) => name)).size > 1 ? Object.fromEntries(names) : {};
}

function MeetingRow({
  clashes,
  clock,
  coming,
  isKept,
  meeting,
  name,
  school,
}: {
  clashes: boolean;
  clock: string | undefined;
  coming: ComingLesson | null;
  isKept: boolean;
  meeting: TodayMeeting;
  name: string;
  school: School | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { classId, day, plans, roll, starts, subjectKey } = meeting;
  const topic = plans.flatMap(({ title }) => title ?? []).join(", ");

  return (
    <LessonRow
      href={isKept && roll ? getRollPath({ classId, day, slot: roll.slot }) : getClassPath(classId)}
      lead={
        <span className="text-muted-foreground w-11 shrink-0 self-center font-mono text-xs tabular-nums">
          {starts && formatClockTime({ locale, time: starts })}
        </span>
      }
      name={name}
      subjectKey={subjectKey}
      title={topic || (coming?.lesson?.title ?? null)}
    >
      {clashes && (
        <>
          <CircleAlertIcon aria-hidden="true" className="text-warning size-4" />
          <span className="sr-only">{t("Same time as another class")}</span>
        </>
      )}
      {roll?.taken && <DoneMark />}
      {clock}
      {school && <SchoolCrest className="size-5" isNamed school={school} />}
    </LessonRow>
  );
}

/** Whether a class's school has our plans and lessons. */
function hasOurs(schools: readonly School[], schoolId: string): boolean {
  return schools.some(({ hasLessons, id }) => id === schoolId && hasLessons);
}

/** Nobody finishes a class before a child who can't be found, or who asked for them. */
const CANT_WAIT = new Set<WaitingLine["kind"]>(["ask", "missing"]);

function splitLines({ isOn, lines }: { isOn: boolean; lines: readonly WaitingLine[] }) {
  const [first] = lines;
  const top = first && (CANT_WAIT.has(first.kind) || !isOn) ? first : null;
  return { others: lines.filter((line) => line !== top), top };
}

type ShownDay = {
  /** The class to put first: the one on now, or one that's over and still owes its attendance. */
  current: TodayMeeting[];
  /** The lesson to get ready, once nothing of today is left to do. */
  first: ComingLesson | null;
  /** The others to get ready. None while a class with an hour is on or still to come. */
  rest: readonly ComingLesson[];
  untaken: TodayMeeting[];
};

function pickShown({
  coming,
  current,
  later,
  untaken,
}: Pick<DayNow, "current" | "later" | "untaken"> & { coming: readonly ComingLesson[] }): ShownDay {
  const [owed, ...others] = untaken;
  const timed = coming.filter(({ time }) => time);

  if (current.length === 0 && owed) {
    return { current: [owed], first: null, rest: timed, untaken: others };
  }

  if (current.length === 0) {
    const [next = null, ...rest] = timed;
    // After the year's last day there's nothing to get ready, and the classes are still theirs to open.
    return { current, first: next, rest: next ? rest : coming, untaken };
  }

  // A class nobody gave an hour may be on all day, and its lessons are what the day is made of.
  const isTimed = [...current, ...later].some(({ starts }) => starts !== null);
  const shown = new Set(current.map(({ classSubjectId }) => classSubjectId));
  const rest = timed.filter(({ classSubjectId }) => !shown.has(classSubjectId));
  return { current, first: null, rest: isTimed ? [] : rest, untaken };
}

/** A teacher's day in every school they work at: the class on now, the rest, and what waits for them. */
export function TeacherDay({
  coming = NOTHING,
  counts = null,
  hasMore = false,
  isKept = false,
  news = NOTHING,
  schools = NO_SCHOOLS,
  today,
}: {
  /** The next lesson of each class and subject. */
  coming?: readonly ComingLesson[];
  counts?: Parameters<typeof useWaitingLines>[0]["counts"];
  /** Something else on the page is to do, so an empty day says nothing. */
  hasMore?: boolean;
  /** Drawn from what this phone kept, so attendance is all there is to open. */
  isKept?: boolean;
  news?: readonly PlanNews[];
  /** What waits for them besides their classes. */
  schools?: readonly WaitingSchool[];
  today: Today;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const now = useNow(today.asOf);
  const roundTests = useRoundTestLines(today);
  // A child who can't be found comes before any test.
  const lines = [...useWaitingLines({ counts, now, schools }), ...(isKept ? [] : roundTests)];
  const { waiting } = usePhoneRolls();
  const [said, setSaid] = useState<readonly string[]>([]);

  const meetings = useOwnRolls(
    pickToday({ from: today.meetings, now, schools: today.schools }),
  ).map((meeting) =>
    said.includes(getMeetingKey(meeting)) ? { ...meeting, state: "taught" as const } : meeting,
  );

  const day = pickNow({ meetings, now });
  const { later } = day;
  const { current, first, rest, untaken } = pickShown({ ...day, coming });
  const isOne = today.schools.length < 2;
  const nameOf = nameLessons({ all: [...coming, ...today.meetings], language: locale });

  const schoolOf = ({ schoolId }: { schoolId: string }) =>
    isOne ? null : (today.schools.find(({ id }) => id === schoolId) ?? null);

  const dayAt = (schoolId: string) =>
    getIsoDay({
      now: new Date(now),
      timeZone: today.schools.find(({ id }) => id === schoolId)?.timeZone ?? "UTC",
    });

  const findComing = ({ classSubjectId, day: on, sessionSlot }: TodayMeeting) =>
    coming.find(
      ({ classSubjectId: id, time }) =>
        id === classSubjectId && time?.day === on && time.slot === sessionSlot,
    ) ?? null;

  const { fixedTests, newcomers, toCheck: work } = today;
  const clocks = getClockNames(today);

  const { others, top } = splitLines({
    isOn: current.some((one) => hasBegun(one, now) && !isOver(one, now)),
    lines,
  });

  const owed = [...untaken, ...today.untaken];
  const unsent = waiting.filter(({ tried }) => tried);

  const isUnsent = ({ classId, day: on, roll }: TodayMeeting) =>
    roll !== null &&
    unsent.some(({ input }) => isSameRoll(input, { classId, day: on, slot: roll.slot }));

  const isNothing =
    !hasMore &&
    [coming, current, fixedTests, later, lines, newcomers, news, owed, work].every(
      ({ length }) => length === 0,
    );

  return (
    <div className="flex flex-col gap-10 empty:hidden">
      {top && <WaitingCard line={top} />}

      {current.length > 0 && (
        <div className="flex flex-col gap-3">
          {current.map((meeting) => (
            <ClassCard
              coming={findComing(meeting)}
              day={
                isOver(meeting, now)
                  ? showNearDay({ day: meeting.day, locale, today: meeting.day })
                  : undefined
              }
              hasLessons={hasOurs(today.schools, meeting.schoolId)}
              isKept={isKept}
              isUnsent={isUnsent(meeting)}
              key={getMeetingKey(meeting)}
              meeting={meeting}
              onSaidHowItWent={() => setSaid((earlier) => [...earlier, getMeetingKey(meeting)])}
              school={schoolOf(meeting)}
              step={getStep({ meeting, now })}
              takesPhotos={today.schools.some(
                ({ id, letsStudentsIn }) => id === meeting.schoolId && letsStudentsIn,
              )}
            />
          ))}
        </div>
      )}

      {first?.time && !isKept && (
        <NextClassCard
          coming={first}
          day={showNearDay({ day: first.time.day, locale, today: dayAt(first.schoolId) })}
          school={schoolOf(first)}
        />
      )}

      {isNothing && (
        <p className="text-muted-foreground text-sm">
          {today.hasClasses ? t("No classes coming up") : t("Nothing waiting for you")}
        </p>
      )}

      {later.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Later today")}</PageSectionTitle>
          <ListGroup>
            {later.map((meeting) => (
              <MeetingRow
                coming={findComing(meeting)}
                isKept={isKept}
                clock={clocks[meeting.schoolId]}
                clashes={meetings.some((other) => other !== meeting && overlaps(other, meeting))}
                key={getMeetingKey(meeting)}
                meeting={meeting}
                name={nameOf(meeting)}
                school={schoolOf(meeting)}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}

      {!isKept && (
        <ComingLessons
          dayAt={dayAt}
          lessons={rest}
          nameOf={nameOf}
          schools={isOne ? NOTHING : today.schools}
        />
      )}

      <AlsoWaiting
        fixedTests={fixedTests}
        isAlone={!top}
        lines={others}
        newcomers={newcomers}
        toCheck={work}
        news={news}
        untaken={owed.map((one) => ({
          ...one,
          slot: "slot" in one ? one.slot : one.roll?.slot,
          today: dayAt(one.schoolId),
        }))}
      />

      {/* Of a class with no card here. Last, so nothing moves when it's sent. */}
      {unsent.length > current.filter((meeting) => isUnsent(meeting)).length && <SavedOnPhone />}
    </div>
  );
}
