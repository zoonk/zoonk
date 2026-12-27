"use client";

import {
  getClassPath,
  getNewPlanPath,
  getPlanPath,
  getRollPath,
  getTeachPath,
} from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type NextPlan } from "@zoonk/core/schools/teaching/get-plan-list";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SubjectLabel } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { CardFrame } from "./card-frame";
import { HowItWent } from "./how-it-went";
import { type DayStep } from "./pick-now";

type School = Today["schools"][number];

type Shown = Pick<
  TodayMeeting,
  "classId" | "className" | "languages" | "plans" | "starts" | "subjectKey" | "subjectName"
>;

/** What it is, when, and at which school when there's more than one. */
function CardHead({
  children,
  day,
  meeting: { className, languages, plans, starts, subjectKey, subjectName },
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
      {plans.map(
        ({ id, title }) =>
          title && (
            <LearnLink
              className="focus-visible:ring-ring/50 hit-area relative w-fit rounded-md text-base font-medium outline-none hover:underline focus-visible:ring-[3px]"
              href={getPlanPath(id)}
              key={id}
            >
              {title}
            </LearnLink>
          ),
      )}
      {children}
    </div>
  );
}

/** What's next for a class with nothing else to do: start what's planned, plan it, or look at the class. */
function OpenClass({
  hasLessons,
  isRead = false,
  meeting: { classId, classSubjectId, day, plans, sessionSlot },
  next,
}: {
  /** With none of our plans there's nothing to start: a class has its topic and its page. */
  hasLessons: boolean;
  /** Nothing to start: it isn't today's, or somebody already said how it went. */
  isRead?: boolean;
  meeting: Shown & Pick<TodayMeeting, "classSubjectId" | "day" | "sessionSlot">;
  next: NextPlan | null;
}) {
  const t = useExtracted();
  const [plan] = plans;

  if (plan && hasLessons) {
    return isRead ? (
      <EnterLink href={getPlanPath(plan.id)} size="lg">
        {t({ description: "[button] Opens the plan of a class.", message: "Open the plan" })}
      </EnterLink>
    ) : (
      <EnterLink href={getTeachPath(plan.id)} size="lg">
        {t({
          description: "[button] A teacher starts giving a class.",
          message: "Start the class",
        })}
      </EnterLink>
    );
  }

  return next && classSubjectId && !plan ? (
    <EnterLink
      href={getNewPlanPath({
        day,
        gradeKey: next.gradeKey,
        itemId: next.itemId,
        slot: sessionSlot,
        subjectId: classSubjectId,
      })}
      size="lg"
    >
      {t({ description: "[button] Plans the class this card is about.", message: "Plan it" })}
    </EnterLink>
  ) : (
    <LearnLink
      className={buttonVariants({ size: "lg", variant: "outline" })}
      href={getClassPath(classId)}
    >
      {t({ description: "Opens the class's own page.", message: "Open the class" })}
    </LearnLink>
  );
}

/** The class that's on, with its one next step. */
export function ClassCard({
  hasLessons,
  isKept,
  meeting,
  next,
  onSaidHowItWent,
  school,
  step,
  takesPhotos,
}: {
  hasLessons: boolean;
  isKept: boolean;
  meeting: TodayMeeting;
  /** What this class would do next, when nobody planned it. */
  next: NextPlan | null;
  onSaidHowItWent: () => void;
  school: School | null;
  step: DayStep;
  takesPhotos: boolean;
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
      {step === "howItWent" && !isKept && (
        <HowItWent meeting={meeting} onSaved={onSaidHowItWent} takesPhotos={takesPhotos} />
      )}
      {step === null && !isKept && (
        <OpenClass
          hasLessons={hasLessons}
          isRead={meeting.state !== "planned"}
          meeting={meeting}
          next={next}
        />
      )}
    </CardFrame>
  );
}

/** After the last class of the day: the next one, whenever it is. */
export function NextClassCard({
  day,
  hasLessons,
  meeting,
  next,
  school,
}: {
  day: string;
  hasLessons: boolean;
  meeting: NonNullable<Today["next"]>;
  next: NextPlan | null;
  school: School | null;
}) {
  return (
    <CardFrame>
      <CardHead day={day} meeting={meeting} school={school}>
        {meeting.plans.length === 0 && next && (
          <span className="text-muted-foreground text-base">{next.title}</span>
        )}
      </CardHead>
      <OpenClass hasLessons={hasLessons} isRead meeting={meeting} next={next} />
    </CardFrame>
  );
}
