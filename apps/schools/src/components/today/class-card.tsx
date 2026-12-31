"use client";

import { getPlanPath, getTeachPath } from "@/lib/library-paths";
import { getClassPath, getRollPath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { SubjectLabel } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { formatClockTime } from "@zoonk/utils/date-format";
import { CloudOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { CardFrame } from "./card-frame";
import { getLessonPath } from "./coming-lessons";
import { HowItWent } from "./how-it-went";
import { type DayStep } from "./pick-now";

type School = Today["schools"][number];

type Shown = Pick<
  TodayMeeting,
  "classId" | "className" | "ends" | "languages" | "starts" | "subjectKey" | "subjectName"
>;

const LINK_CLASS =
  "focus-visible:ring-ring/50 hit-area relative w-fit rounded-md outline-none hover:underline focus-visible:ring-[3px]";

/** What it is, when, what it's about, and at which school when there's more than one. */
function CardHead({
  children,
  day,
  lessons,
  meeting: { classId, className, ends, languages, starts, subjectKey, subjectName },
  school,
}: {
  children?: React.ReactNode;
  day?: string;
  lessons: readonly { href: string; title: string }[];
  meeting: Shown;
  school: School | null;
}) {
  const locale = useAppLocale();

  const hours = [starts, ends]
    .flatMap((time) => (time ? formatClockTime({ locale, time }) : []))
    .join(" – ");

  const when = [day, hours].filter(Boolean).join(", ");

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <span className="flex min-h-5.5 flex-wrap items-center gap-2.5">
        {subjectName && (
          <SubjectLabel subject={getSchoolSubject(subjectKey)}>
            {readName({ language: locale, languages, name: subjectName })}
          </SubjectLabel>
        )}
        {when && (
          <span className="text-muted-foreground font-mono text-xs first-letter:uppercase">
            {when}
          </span>
        )}
        {school && <SchoolCrest className="size-5" isNamed school={school} />}
      </span>
      <h2 className="text-readout wrap-anywhere">
        <LearnLink className={LINK_CLASS} href={getClassPath(classId)}>
          {className}
        </LearnLink>
      </h2>
      {lessons.map(({ href, title }) => (
        <LearnLink className={cn(LINK_CLASS, "text-base font-medium")} href={href} key={href}>
          <ItemLine text={title} />
        </LearnLink>
      ))}
      {children}
    </div>
  );
}

function OpenPlan({ isSecond = false, planId }: { isSecond?: boolean; planId: string }) {
  const t = useExtracted();
  const words = t({ description: "[button] Opens the plan of a class.", message: "Open the plan" });

  return isSecond ? (
    <LearnLink
      className={buttonVariants({ size: "lg", variant: "outline" })}
      href={getPlanPath(planId)}
    >
      {words}
    </LearnLink>
  ) : (
    <EnterLink href={getPlanPath(planId)} size="lg">
      {words}
    </EnterLink>
  );
}

/** Plans what comes next, or looks at a class with nothing that says it. */
function PlanIt({ coming }: { coming: ComingLesson }) {
  const t = useExtracted();

  return coming.lesson ? (
    <EnterLink href={getLessonPath(coming)} size="lg">
      {t({ description: "[button] Plans the class this card is about.", message: "Plan it" })}
    </EnterLink>
  ) : (
    <OpenClass classId={coming.classId} />
  );
}

function OpenClass({ classId }: { classId: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={buttonVariants({ size: "lg", variant: "outline" })}
      href={getClassPath(classId)}
    >
      {t({ description: "Opens the class's own page.", message: "Open the class" })}
    </LearnLink>
  );
}

/** What's next once attendance is taken: start what's planned, plan it, or look at the class. */
function NextStep({
  coming,
  hasLessons,
  meeting: { classId, plans, state },
}: {
  coming: ComingLesson | null;
  /** With none of our plans there's nothing to start: a class has its topic and its page. */
  hasLessons: boolean;
  meeting: TodayMeeting;
}) {
  const t = useExtracted();
  const [plan] = plans;

  if (plan && hasLessons) {
    return state === "planned" ? (
      <EnterLink href={getTeachPath(plan.id)} size="lg">
        {t({
          description: "[button] A teacher starts giving a class.",
          message: "Start the class",
        })}
      </EnterLink>
    ) : (
      <OpenPlan planId={plan.id} />
    );
  }

  return coming && !plan ? <PlanIt coming={coming} /> : <OpenClass classId={classId} />;
}

/** The class that's on, with its one next step. */
export function ClassCard({
  coming,
  day,
  hasLessons,
  isKept,
  isUnsent,
  meeting,
  onSaidHowItWent,
  school,
  step,
  takesPhotos,
}: {
  /** What this class would do, when nobody planned it. */
  coming: ComingLesson | null;
  /** Said for one that's over, whose attendance still waits. */
  day?: string;
  hasLessons: boolean;
  isKept: boolean;
  /** Its attendance is on this phone and nowhere else yet. */
  isUnsent: boolean;
  meeting: TodayMeeting;
  onSaidHowItWent: () => void;
  school: School | null;
  step: DayStep;
  takesPhotos: boolean;
}) {
  const t = useExtracted();
  const { classId, note, plans, roll } = meeting;
  const place = { classId, day: meeting.day, slot: roll?.slot };
  const [plan] = plans;

  const planned = plans.flatMap(({ id, title }) =>
    title ? [{ href: getPlanPath(id), title }] : [],
  );

  const suggested = coming?.lesson
    ? [{ href: getLessonPath(coming), title: coming.lesson.title }]
    : [];

  return (
    <CardFrame>
      <CardHead
        day={day}
        lessons={planned.length > 0 ? planned : suggested}
        meeting={meeting}
        school={school}
      >
        {note && (
          <p className="max-w-column text-sm wrap-anywhere">
            <span className="text-muted-foreground">
              {t({
                description:
                  "Before what a teacher wrote at the end of the last class, for whoever gives this one.",
                message: "From last class:",
              })}
            </span>{" "}
            {note}
          </p>
        )}
        {roll?.taken && (
          <LearnLink
            className="focus-visible:ring-ring/50 hit-area relative flex w-fit max-w-full items-center gap-2 rounded-md text-base font-medium outline-none focus-visible:ring-[3px]"
            href={getRollPath(place)}
          >
            {isUnsent ? (
              <CloudOffIcon aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <DoneMark />
            )}
            <span className="shrink-0">
              <span className="sr-only">{t("Attendance")}</span>{" "}
              {t({
                description: "How many students are here, of how many in the class.",
                message: "{here, number} of {of, number}",
                values: roll.taken,
              })}
            </span>
            {isUnsent && (
              <span className="text-muted-foreground truncate text-sm font-normal" role="status">
                {t("Saved on this device")}
              </span>
            )}
          </LearnLink>
        )}
      </CardHead>
      {step === "attendance" && (
        <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
          {plan && hasLessons && !isKept && <OpenPlan isSecond planId={plan.id} />}
          {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page. */}
          <EnterLink href={getRollPath(place)} size="lg">
            {t("Take attendance")}
          </EnterLink>
        </div>
      )}
      {step === "howItWent" && !isKept && (
        <HowItWent meeting={meeting} onSaved={onSaidHowItWent} takesPhotos={takesPhotos} />
      )}
      {step === null && !isKept && (
        <NextStep coming={coming} hasLessons={hasLessons} meeting={meeting} />
      )}
    </CardFrame>
  );
}

/** With no class left today: the first one to come, to get ready. */
export function NextClassCard({
  coming,
  day,
  school,
}: {
  coming: ComingLesson;
  day: string;
  school: School | null;
}) {
  const { lesson, time } = coming;

  return (
    <CardFrame>
      <CardHead
        day={day}
        lessons={lesson ? [{ href: getLessonPath(coming), title: lesson.title }] : []}
        meeting={{ ...coming, ends: time?.ends ?? null, starts: time?.starts ?? null }}
        school={school}
      />
      {lesson?.planId ? <OpenPlan planId={lesson.planId} /> : <PlanIt coming={coming} />}
    </CardFrame>
  );
}
