"use client";

import { showComingDay } from "@/lib/school-clock";
import { getClassPath, getNewcomerPath, getRollPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { usePhoneRolls } from "@/offline/use-phone-rolls";
import { isSameRoll } from "@/offline/waiting-rolls";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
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
import { formatClockTime, formatIsoDate } from "@zoonk/utils/date-format";
import { getTimeZoneOffsetName } from "@zoonk/utils/time-zone";
import { CircleAlertIcon, ClipboardListIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SavedOnPhone } from "../attendance/saved-on-phone";
import { SchoolCrest } from "../class/school-crest";
import { ClassCard, NextClassCard } from "./class-card";
import { getStep, hasBegun, overlaps, pickNow } from "./pick-now";
import { useNow } from "./use-now";
import { type WaitingLine, type WaitingSchool, useWaitingLines } from "./use-waiting-lines";
import { WaitingCard, WaitingRow } from "./waiting-card";

type School = Today["schools"][number];

const NO_SCHOOLS: readonly WaitingSchool[] = [];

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
  meeting: { classId, className, day, languages, roll, starts, subjectKey, subjectName },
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
        <ListRowTitle>{className}</ListRowTitle>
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
        {subjectName && readName({ language: locale, languages, name: subjectName })}
        {school && <SchoolCrest className="size-5" isNamed school={school} />}
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** What waits besides the card: the school's own lines first, then this person's classes. */
function AlsoWaiting({
  isAlone,
  lines,
  newcomers,
  untaken,
}: Pick<Today, "newcomers"> & {
  /** Nothing more urgent is above it. */
  isAlone: boolean;
  lines: readonly WaitingLine[];
  untaken: TodayMeeting[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (lines.length + newcomers.length + untaken.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{isAlone ? t("To check") : t("Also waiting")}</PageSectionTitle>
      <ListGroup>
        {lines.map((line) => (
          <WaitingRow key={line.key} line={line} />
        ))}
        {untaken.map((meeting) => (
          <ListRowLink
            href={getRollPath({
              classId: meeting.classId,
              day: meeting.day,
              slot: meeting.roll?.slot,
            })}
            key={toKey(meeting)}
          >
            <ListRowIcon>
              <ClipboardListIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "A class whose attendance nobody took yet. {name} is the class.",
                  message: "Attendance not taken, {name}",
                  values: { name: meeting.className },
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
        {newcomers.map(({ className, enrollmentId, name, startsOn }) => (
          <ListRowLink href={getNewcomerPath(enrollmentId)} key={enrollmentId}>
            <ListRowIcon>
              <UserPlusIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "{name} is a new student and {className} the class.",
                  message: "{name} joins {className}",
                  values: { className, name },
                })}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {formatIsoDate({ isoDate: startsOn, locale, today: startsOn })}
            </ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** After the day's last class: the next one, whenever it is. */
function ComingClass({
  meeting,
  now,
  school,
  schools,
}: {
  meeting: NonNullable<Today["next"]>;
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
      meeting={meeting}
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
  schools = NO_SCHOOLS,
  today,
}: {
  counts?: Parameters<typeof useWaitingLines>[0]["counts"];
  /** Something else on the page is to do, so an empty day says nothing. */
  hasMore?: boolean;
  /** Drawn from what this phone kept, so attendance is all there is to open. */
  isKept?: boolean;
  /** What waits for them besides their classes. */
  schools?: readonly WaitingSchool[];
  today: Today;
}) {
  const t = useExtracted();
  const now = useNow(today.asOf);
  const lines = useWaitingLines({ counts, now, schools });
  const { waiting } = usePhoneRolls();
  const [said, setSaid] = useState<readonly string[]>([]);

  const meetings = useOwnRolls(today.meetings).map((meeting) =>
    said.includes(toKey(meeting)) ? { ...meeting, state: "taught" as const } : meeting,
  );

  const { current, later, untaken } = pickNow({ meetings, now });
  const isOne = today.schools.length < 2;

  const schoolOf = ({ schoolId }: { schoolId: string }) =>
    isOne ? null : (today.schools.find(({ id }) => id === schoolId) ?? null);

  const { newcomers, next } = today;
  const clocks = getClockNames(today);
  const { others, top } = splitLines({ isOn: current.some((one) => hasBegun(one, now)), lines });
  const isEmpty = current.length + later.length + untaken.length + newcomers.length === 0;
  const isNothing = isEmpty && lines.length === 0 && next === null && !hasMore;

  return (
    <div className="flex flex-col gap-10">
      {waiting.some(({ tried }) => tried) && <SavedOnPhone />}

      {top && <WaitingCard line={top} />}

      {current.length > 0 && (
        <div className="flex flex-col gap-3">
          {current.map((meeting) => (
            <ClassCard
              isKept={isKept}
              key={toKey(meeting)}
              meeting={meeting}
              onSaidHowItWent={() => setSaid((earlier) => [...earlier, toKey(meeting)])}
              school={schoolOf(meeting)}
              step={getStep({ meeting, now })}
            />
          ))}
        </div>
      )}

      {current.length === 0 && next && !isKept && (
        <ComingClass meeting={next} now={now} school={schoolOf(next)} schools={today.schools} />
      )}

      {isNothing && (
        <p className="text-muted-foreground text-sm">
          {today.hasClasses ? t("No classes coming up") : t("Nothing waiting for you")}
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

      <AlsoWaiting isAlone={!top} lines={others} newcomers={newcomers} untaken={untaken} />
    </div>
  );
}
