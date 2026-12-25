"use client";

import { getSchoolSubject } from "@/lib/school-subject";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { SubjectLabel } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { CardFrame } from "../today/card-frame";
import { useOpenItem } from "./use-open-item";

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
export function TopCard({ item, languages }: { item: DayItem; languages: string[] }) {
  const t = useExtracted();
  const language = useAppLocale();
  const { href, isOpening, open } = useOpenItem(item);

  const label = item.isStarted
    ? t({ description: "Goes on with work already begun.", message: "Continue" })
    : t({ description: "[start-button] Begins a lesson, a practice or a task.", message: "Start" });

  return (
    <Card
      action={
        href ? (
          <EnterLink className="shrink-0" href={href} size="lg">
            {label}
          </EnterLink>
        ) : (
          <EnterButton busy={isOpening} className="shrink-0" onClick={open} size="lg">
            {label}
          </EnterButton>
        )
      }
      detail={item.minutes ? t("{minutes, number} min", { minutes: item.minutes }) : null}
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
