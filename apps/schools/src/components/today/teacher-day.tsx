"use client";

import { pickToday, showComingDay } from "@/lib/school-clock";
import { getClassPath, getRollPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { usePhoneRolls } from "@/offline/use-phone-rolls";
import { isSameRoll } from "@/offline/waiting-rolls";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type NextPlan } from "@zoonk/core/schools/teaching/get-plan-list";
import { type PlanNews } from "@zoonk/core/schools/teaching/plan-news";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { formatClockTime } from "@zoonk/utils/date-format";
import { getTimeZoneOffsetName } from "@zoonk/utils/time-zone";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SavedOnPhone } from "../attendance/saved-on-phone";
import { SchoolCrest } from "../class/school-crest";
import { AlsoWaiting } from "./also-waiting";
import { ClassCard, NextClassCard } from "./class-card";
import { getMeetingKey, getStep, hasBegun, overlaps, pickNow } from "./pick-now";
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
  isKept,
  meeting: { classId, className, day, languages, plans, roll, starts, subjectKey, subjectName },
  school,
}: {
  clashes: boolean;
  clock: string | undefined;
  isKept: boolean;
  meeting: TodayMeeting;
  school: School | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const topic = plans.flatMap(({ title }) => title ?? []).join(", ");
  const subject = subjectName && readName({ language: locale, languages, name: subjectName });

  return (
    <ListRowLink
      href={isKept && roll ? getRollPath({ classId, day, slot: roll.slot }) : getClassPath(classId)}
    >
      <span className="text-muted-foreground w-11 shrink-0 self-center font-mono text-xs tabular-nums">
        {starts && formatClockTime({ locale, time: starts })}
      </span>
      <ListRowLeading>
        <SubjectGlyph subject={getSchoolSubject(subjectKey)} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="line-clamp-2">
          {topic ? <ItemLine text={topic} /> : (subject ?? className)}
        </ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">
        {clashes && (
          <>
            <CircleAlertIcon aria-hidden="true" className="text-warning size-4" />
            <span className="sr-only">{t("Same time as another class")}</span>
          </>
        )}
        {roll?.taken && <DoneMark />}
        {clock && <span className="font-mono">{clock}</span>}
        {(topic || subject) && className}
        {school && <SchoolCrest className="size-5" isNamed school={school} />}
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** Whether a class's school has our plans and lessons. */
function hasOurs(schools: readonly School[], schoolId: string): boolean {
  return schools.some(({ hasLessons, id }) => id === schoolId && hasLessons);
}

/** After the day's last class: the next one, whenever it is. */
function ComingClass({
  meeting,
  next,
  now,
  school,
  schools,
}: {
  meeting: NonNullable<Today["next"]>;
  next: NextPlan | null;
  now: number;
  school: School | null;
  schools: readonly School[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const timeZone = schools.find(({ id }) => id === meeting.schoolId)?.timeZone ?? "UTC";
  const today = getIsoDay({ now: new Date(now), timeZone });

  return (
    <NextClassCard
      day={
        meeting.day === addIsoDays({ day: today, days: 1 })
          ? t("Tomorrow")
          : showComingDay({ day: meeting.day, locale, today })
      }
      hasLessons={hasOurs(schools, meeting.schoolId)}
      meeting={meeting}
      next={next}
      school={school}
    />
  );
}

/** Nobody finishes a class before a child who can't be found, or who asked for them. */
const CANT_WAIT = new Set<WaitingLine["kind"]>(["ask", "missing"]);

function splitLines({ isOn, lines }: { isOn: boolean; lines: readonly WaitingLine[] }) {
  const [first] = lines;
  const top = first && (CANT_WAIT.has(first.kind) || !isOn) ? first : null;
  return { others: lines.filter((line) => line !== top), top };
}

/** A teacher's day in every school they work at: the class on now, the rest, and what waits for them. */
export function TeacherDay({
  counts = null,
  hasMore = false,
  isKept = false,
  news = NOTHING,
  nextPlans = NOTHING,
  schools = NO_SCHOOLS,
  today,
}: {
  counts?: Parameters<typeof useWaitingLines>[0]["counts"];
  /** Something else on the page is to do, so an empty day says nothing. */
  hasMore?: boolean;
  /** Drawn from what this phone kept, so attendance is all there is to open. */
  isKept?: boolean;
  news?: readonly PlanNews[];
  /** What each class would do the next time it's free. */
  nextPlans?: readonly NextPlan[];
  /** What waits for them besides their classes. */
  schools?: readonly WaitingSchool[];
  today: Today;
}) {
  const t = useExtracted();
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

  const { current, later, untaken } = pickNow({ meetings, now });
  const isOne = today.schools.length < 2;

  const schoolOf = ({ schoolId }: { schoolId: string }) =>
    isOne ? null : (today.schools.find(({ id }) => id === schoolId) ?? null);

  const findNext = ({
    classSubjectId,
    day,
    sessionSlot,
  }: TodayMeeting | NonNullable<Today["next"]>) =>
    nextPlans.find(
      (one) => one.classSubjectId === classSubjectId && one.day === day && one.slot === sessionSlot,
    ) ?? null;

  const { fixedTests, newcomers, next, toCheck: work } = today;
  const clocks = getClockNames(today);
  const { others, top } = splitLines({ isOn: current.some((one) => hasBegun(one, now)), lines });

  const toCheck = untaken.length + newcomers.length + fixedTests.length + news.length + work.length;
  const isEmpty = current.length + later.length + toCheck === 0;

  const isNothing = isEmpty && lines.length === 0 && next === null && !hasMore;

  return (
    <div className="flex flex-col gap-10 empty:hidden">
      {waiting.some(({ tried }) => tried) && <SavedOnPhone />}

      {top && <WaitingCard line={top} />}

      {current.length > 0 && (
        <div className="flex flex-col gap-3">
          {current.map((meeting) => (
            <ClassCard
              hasLessons={hasOurs(today.schools, meeting.schoolId)}
              isKept={isKept}
              key={getMeetingKey(meeting)}
              meeting={meeting}
              next={findNext(meeting)}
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

      {current.length === 0 && next && !isKept && (
        <ComingClass
          meeting={next}
          next={findNext(next)}
          now={now}
          school={schoolOf(next)}
          schools={today.schools}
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
                isKept={isKept}
                clock={clocks[meeting.schoolId]}
                clashes={meetings.some((other) => other !== meeting && overlaps(other, meeting))}
                key={getMeetingKey(meeting)}
                meeting={meeting}
                school={schoolOf(meeting)}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}

      <AlsoWaiting
        fixedTests={fixedTests}
        isAlone={!top}
        lines={others}
        newcomers={newcomers}
        toCheck={work}
        news={news}
        untaken={untaken}
      />
    </div>
  );
}
