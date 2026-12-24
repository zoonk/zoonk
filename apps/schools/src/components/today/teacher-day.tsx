"use client";

import { showComingDay } from "@/lib/school-clock";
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
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { formatClockTime } from "@zoonk/utils/date-format";
import { getTimeZoneOffsetName } from "@zoonk/utils/time-zone";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SavedOnPhone } from "../attendance/saved-on-phone";
import { SchoolCrest } from "../class/school-crest";
import { ClassCard, NextClassCard } from "./class-card";
import { getStep, overlaps, pickNow } from "./pick-now";
import { ToCheck } from "./to-check";
import { useNow } from "./use-now";

type School = Today["schools"][number];

const NOTHING: readonly never[] = [];

function toKey({ classId, classSubjectId, day, starts }: TodayMeeting): string {
  return `${classId}:${classSubjectId}:${day}:${starts}`;
}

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
        <ListRowTitle>{plans[0]?.title ?? className}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">
        {plans[0]?.title && <span>{className}</span>}
        {clashes && (
          <>
            <CircleAlertIcon aria-hidden="true" className="text-warning size-4" />
            <span className="sr-only">{t("Same time as another class")}</span>
          </>
        )}
        {roll?.taken && <DoneMark />}
        {clock && <span className="font-mono">{clock}</span>}
        {subjectName && readName({ language: locale, languages, name: subjectName })}
        {school && <SchoolCrest className="size-5" isNamed school={school} />}
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** A teacher's day in every school they work at: the class on now, the rest, and what waits for them. */
export function TeacherDay({
  isKept = false,
  news = NOTHING,
  nextPlans = NOTHING,
  today,
  toRead = 0,
}: {
  /** Drawn from what this phone kept, so attendance is all there is to open. */
  isKept?: boolean;
  news?: readonly PlanNews[];
  /** What each class would do the next time it's free. */
  nextPlans?: readonly NextPlan[];
  today: Today;
  /** How many plans wait for this person. */
  toRead?: number;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const now = useNow(today.asOf);
  const { waiting } = usePhoneRolls();
  const [said, setSaid] = useState<readonly string[]>([]);

  const meetings = useOwnRolls(today.meetings).map((meeting) =>
    said.includes(toKey(meeting)) ? { ...meeting, state: "taught" as const } : meeting,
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

  const toCheck =
    untaken.length + today.newcomers.length + today.fixedTests.length + news.length + toRead;

  const { next } = today;
  const clocks = getClockNames(today);
  const nextZone = today.schools.find(({ id }) => id === next?.schoolId)?.timeZone ?? "UTC";
  const nextToday = getIsoDay({ now: new Date(now), timeZone: nextZone });
  const isTomorrow = next?.day === addIsoDays({ day: nextToday, days: 1 });
  const hasMore = later.length + toCheck > 0;

  return (
    <div className="flex flex-col gap-10">
      {waiting.some(({ tried }) => tried) && <SavedOnPhone />}

      {current.length > 0 && (
        <div className="flex flex-col gap-3">
          {current.map((meeting) => (
            <ClassCard
              isKept={isKept}
              key={toKey(meeting)}
              meeting={meeting}
              next={findNext(meeting)}
              onSaidHowItWent={() => setSaid((earlier) => [...earlier, toKey(meeting)])}
              school={schoolOf(meeting)}
              step={getStep({ meeting, now })}
            />
          ))}
        </div>
      )}

      {current.length === 0 && next && !isKept && (
        <NextClassCard
          day={
            isTomorrow ? t("Tomorrow") : showComingDay({ day: next.day, locale, today: nextToday })
          }
          meeting={next}
          next={findNext(next)}
          school={schoolOf(next)}
        />
      )}

      {current.length === 0 && !next && !hasMore && (
        // Not under somebody who needs them: that is something to do.
        <p className="text-muted-foreground text-sm [:is([data-slot=asks-card],[data-slot=absences-card],[data-slot=family-requests])~*_&]:hidden">
          {today.hasClasses ? t("No classes coming up") : t("Nothing to do today")}
        </p>
      )}

      {later.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Later")}</PageSectionTitle>
          <ListGroup>
            {later.map((meeting) => (
              <MeetingRow
                isKept={isKept}
                clock={clocks[meeting.schoolId]}
                clashes={meetings.some((other) => other !== meeting && overlaps(other, meeting))}
                key={toKey(meeting)}
                meeting={meeting}
                school={schoolOf(meeting)}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}

      {toCheck > 0 && (
        <ToCheck
          fixedTests={today.fixedTests}
          newcomers={today.newcomers}
          news={news}
          toRead={toRead}
          untaken={untaken}
        />
      )}
    </div>
  );
}
