"use client";

import { getClassPath, getRollPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SubjectLabel } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { HowItWent } from "./how-it-went";
import { type DayStep } from "./pick-now";

type School = Today["schools"][number];

type Shown = Pick<
  TodayMeeting,
  "classId" | "className" | "languages" | "starts" | "subjectKey" | "subjectName"
>;

function CardFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="ring-border flex flex-col gap-6 rounded-2xl p-5 ring-1 ring-inset sm:flex-row sm:items-end sm:justify-between sm:p-7">
      {children}
    </div>
  );
}

/** What it is, when, and at which school when there's more than one. */
function CardHead({
  children,
  day,
  meeting: { className, languages, starts, subjectKey, subjectName },
  school,
}: {
  children?: React.ReactNode;
  day?: string;
  meeting: Shown;
  school: School | null;
}) {
  const locale = useAppLocale();
  const when = [day, starts && formatClockTime({ locale, time: starts })].filter(Boolean).join(" ");

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <span className="flex min-h-5.5 flex-wrap items-center gap-2.5">
        {subjectName && (
          <SubjectLabel subject={getSchoolSubject(subjectKey)}>
            {readName({ language: locale, languages, name: subjectName })}
          </SubjectLabel>
        )}
        {when && <span className="text-muted-foreground font-mono text-xs">{when}</span>}
        {school && <SchoolCrest className="size-5" isNamed school={school} />}
      </span>
      <h2 className="text-readout wrap-anywhere">{className}</h2>
      {children}
    </div>
  );
}

/** The class that's on, with its one next step. */
export function ClassCard({
  isKept,
  meeting,
  onSaidHowItWent,
  school,
  step,
}: {
  isKept: boolean;
  meeting: TodayMeeting;
  onSaidHowItWent: () => void;
  school: School | null;
  step: DayStep;
}) {
  const t = useExtracted();
  const { classId, day, roll } = meeting;
  const slot = roll?.slot;

  return (
    <CardFrame>
      <CardHead meeting={meeting} school={school}>
        {roll?.taken && (
          <LearnLink
            className="focus-visible:ring-ring/50 hit-area relative flex w-fit items-center gap-2 rounded-md text-base font-medium outline-none focus-visible:ring-[3px]"
            href={getRollPath({ classId, day, slot })}
          >
            <DoneMark />
            <span>
              <span className="sr-only">{t("Attendance")}</span>{" "}
              {t({
                description: "How many students are here, of how many in the class.",
                message: "{here, number} of {of, number}",
                values: roll.taken,
              })}
            </span>
          </LearnLink>
        )}
      </CardHead>
      {step === "attendance" && (
        <EnterLink href={getRollPath({ classId, day, slot })} size="lg">
          {t("Take attendance")}
        </EnterLink>
      )}
      {step === "howItWent" && !isKept && <HowItWent meeting={meeting} onSaved={onSaidHowItWent} />}
      {step === null && !isKept && (
        <LearnLink
          className={buttonVariants({ size: "lg", variant: "outline" })}
          href={getClassPath(classId)}
        >
          {t({ description: "Opens the class's own page.", message: "Open the class" })}
        </LearnLink>
      )}
    </CardFrame>
  );
}

/** After the last class of the day: the next one, whenever it is. */
export function NextClassCard({
  day,
  meeting,
  school,
}: {
  day: string;
  meeting: NonNullable<Today["next"]>;
  school: School | null;
}) {
  const t = useExtracted();

  return (
    <CardFrame>
      <CardHead day={day} meeting={meeting} school={school} />
      <LearnLink
        className={buttonVariants({ size: "lg", variant: "outline" })}
        href={getClassPath(meeting.classId)}
      >
        {t({ description: "Opens the class's own page.", message: "Open the class" })}
      </LearnLink>
    </CardFrame>
  );
}
