"use client";

import { showNearDay } from "@/lib/school-clock";
import { getSchoolSubject } from "@/lib/school-subject";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { SubjectLabel } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useTestDays } from "../tests/use-test-days";
import { CardFrame } from "../today/card-frame";
import { StartItem } from "./start-item";

function Card({
  action,
  children,
  detail,
  title,
}: {
  action: React.ReactNode;
  children?: React.ReactNode;
  detail?: React.ReactNode;
  title: string;
}) {
  return (
    <CardFrame>
      <div className="flex min-w-0 flex-col gap-3">
        {children}
        <h2 className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere">
          {title}
        </h2>
        {detail && <span className="text-muted-foreground font-mono text-xs">{detail}</span>}
      </div>
      {action}
    </CardFrame>
  );
}

/** The one thing to do now. */
export function TopCard({
  item,
  languages,
  today,
}: {
  item: DayItem;
  languages: string[];
  today: string;
}) {
  const t = useExtracted();
  const showDays = useTestDays();
  const language = useAppLocale();

  const { dueOn, kind, minutes, opensOn } = item;

  // A test is on its days, and anything else is done by its own.
  const showDue = (day: string) =>
    kind === "test"
      ? showDays({ day, opensOn, today })
      : t({
          description: "How long a test stays open. {day} is a weekday or a date.",
          message: "Until {day}",
          values: { day: showNearDay({ day, locale: language, today }) },
        });

  // How long it takes, and how long there still is. Something late is simply next, so its day is left out.
  const detail = [
    minutes && t("{minutes, number} min", { minutes }),
    dueOn && dueOn >= today && showDue(dueOn),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card
      action={<StartItem className="shrink-0" item={item} size="lg" />}
      detail={detail}
      title={item.title}
    >
      <SubjectLabel subject={getSchoolSubject(item.subject.key)}>
        {readName({ language, languages, name: item.subject.name })}
      </SubjectLabel>
    </Card>
  );
}

/** For whoever was away: one door to all of it, in the order the class did it. */
export function CatchUpCard({
  days,
  hasToDo,
  isFirst,
}: {
  days: string;
  /** False when there's only what was on the board. */
  hasToDo: boolean;
  /** Nothing the class has open right now comes before it. */
  isFirst: boolean;
}) {
  const t = useExtracted();

  const start = hasToDo
    ? t({ description: "[start-button] Begins a lesson, a practice or a task.", message: "Start" })
    : t({ description: "[open-action] Opens what waits for someone.", message: "Open" });

  return (
    <Card
      action={
        isFirst ? (
          <EnterLink className="shrink-0" href="/catch-up" size="lg">
            {start}
          </EnterLink>
        ) : (
          <LearnLink
            className={cn(buttonVariants({ size: "lg", variant: "outline" }), "shrink-0")}
            href="/catch-up"
          >
            {start}
          </LearnLink>
        )
      }
      detail={days}
      title={t("While you were away")}
    />
  );
}
