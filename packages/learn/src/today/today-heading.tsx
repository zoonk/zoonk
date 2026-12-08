"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { TITLE_ROW_CLASS } from "../_components/title-row";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { useShortDayRange } from "../plan/use-short-plan";
import { TitleBuddy } from "./today-at-rest";
import { useTodayScreen } from "./today-context";
import { DayTime } from "./today-day-progress";
import { useAllBlocksSkipped, useDayState, useIsDayOff, useWelcomeBack } from "./use-today-copy";

function FitToTimeLeft() {
  const t = useExtracted();
  const routes = useLearnRoutes();

  return (
    <p>
      {t({
        description:
          "Above Today, when the plan has more lessons than days left. Followed by a link that opens the plan to change it.",
        message: "Let's fit your plan to the time left.",
      })}{" "}
      <LearnLink
        className="text-foreground hit-area focus-visible:ring-ring/50 relative inline-flex items-center gap-0.5 rounded-sm font-medium outline-none focus-visible:ring-[3px]"
        href={routes.journey}
      >
        {t("Adjust your plan")}
        <ChevronRightIcon aria-hidden="true" className="size-4" />
      </LearnLink>
    </p>
  );
}

/**
 * One line at most, and only what changes today: a normal day has none. A return after days away
 * leads with its welcome, so the plan's state waits for the learner to start.
 */
function TodayLine() {
  const t = useExtracted();
  const dayRange = useShortDayRange();
  const welcomeBack = useWelcomeBack();
  const { today } = useTodayScreen();
  const { exam, goal, shortPlan } = today;

  if (welcomeBack) {
    return null;
  }

  if (shortPlan) {
    return (
      <PageSubtitle>
        {dayRange({ days: shortPlan.days, first: shortPlan.day, last: shortPlan.day })}
      </PageSubtitle>
    );
  }

  if (today.progress?.status?.kind === "needsAdjusting") {
    return (
      <PageSubtitle>
        <FitToTimeLeft />
      </PageSubtitle>
    );
  }

  if (exam?.stage === "finalStretch" && goal.daysLeft !== null && goal.daysLeft > 0) {
    return (
      <PageSubtitle>
        {goal.dateEstimated
          ? t("{exam} in {days, plural, one {~# day} other {~# days}}", {
              days: goal.daysLeft,
              exam: exam.examName,
            })
          : t("{exam} in {days, plural, one {# day} other {# days}}", {
              days: goal.daysLeft,
              exam: exam.examName,
            })}
      </PageSubtitle>
    );
  }

  return null;
}

/** The day's title says where the day stands: a day off, a done day, a return after days away. */
function useDayTitle(): string {
  const t = useExtracted();
  const allSkipped = useAllBlocksSkipped();
  const welcomeBack = useWelcomeBack();
  const dayOff = useIsDayOff();
  const state = useDayState();

  if (allSkipped) {
    return t("Nothing left for today");
  }

  if (dayOff) {
    return t({ description: "Today's title on a day the plan has no study.", message: "Day off" });
  }

  if (state === "done") {
    return t("Done for today");
  }

  return welcomeBack ? t("Welcome back") : t("Today");
}

export function TodayHeading({ className }: { className?: string }) {
  const title = useDayTitle();
  const dayOff = useIsDayOff();
  const { buddy } = useTodayScreen();

  return (
    <PageHeader className={className}>
      <PageHeaderContent className="w-full">
        {dayOff && <TitleBuddy buddy={buddy} sleeping />}
        <div className={cn(TITLE_ROW_CLASS, "items-baseline")}>
          <PageTitle>{title}</PageTitle>
          <DayTime className="text-2xl" />
        </div>

        <TodayLine />
      </PageHeaderContent>
    </PageHeader>
  );
}
