"use client";

import { showComingDay } from "@/lib/school-clock";
import { getClassPath, getNewcomerPath, getRollPath, getTestPath } from "@/lib/school-paths";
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
import { CircleAlertIcon, ClipboardListIcon, KeyRoundIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SavedOnPhone } from "../attendance/saved-on-phone";
import { SchoolCrest } from "../class/school-crest";
import { ClassCard, NextClassCard } from "./class-card";
import { getStep, overlaps, pickNow } from "./pick-now";
import { useNow } from "./use-now";

type School = Today["schools"][number];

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

function ToCheck({
  fixedTests,
  newcomers,
  untaken,
}: Pick<Today, "fixedTests" | "newcomers"> & { untaken: TodayMeeting[] }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <PageSection>
      <PageSectionTitle>{t("To check")}</PageSectionTitle>
      <ListGroup>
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
        {fixedTests.map(({ assignmentId, className, isWaiting, title }) => (
          <ListRowLink href={getTestPath(assignmentId)} key={assignmentId}>
            <ListRowIcon>
              <KeyRoundIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {isWaiting
                  ? t({
                      description:
                        "A question of a test in a closed term has a wrong answer key, and somebody has to decide. {title} is the test and {name} the class.",
                      message: "A question in “{title}” has a wrong answer key, {name}",
                      values: { name: className, title },
                    })
                  : t({
                      description:
                        "A question of a test had a wrong answer key, and every student got its point. {title} is the test and {name} the class.",
                      message: "We corrected a question in “{title}”, {name}",
                      values: { name: className, title },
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

/** A teacher's day in every school they work at: the class on now, the rest, and what waits for them. */
export function TeacherDay({
  isKept = false,
  today,
}: {
  /** Drawn from what this phone kept, so attendance is all there is to open. */
  isKept?: boolean;
  today: Today;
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

  const toCheck = untaken.length + today.newcomers.length + today.fixedTests.length;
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
        <ToCheck fixedTests={today.fixedTests} newcomers={today.newcomers} untaken={untaken} />
      )}
    </div>
  );
}
