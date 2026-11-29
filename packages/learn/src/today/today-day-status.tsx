"use client";

import { Spinner } from "@zoonk/ui/components/spinner";
import { CalendarClockIcon, ClockIcon, MoonIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DoneMark } from "../_components/status-mark";
import { LearnLink } from "../learn-link";
import { usePastDateText } from "../plan/plan-status-label";
import { useTodayScreen } from "./today-context";
import { TodayStatusClause, TodayStatusLine, TodayStatusSentence } from "./today-status-line";
import {
  useAllBlocksSkipped,
  useDayState,
  useHasNextBlock,
  useTodayPastDate,
  useUpNextLessons,
} from "./use-today-copy";

function DoneStatus({ className }: { className?: string }) {
  const t = useExtracted();
  const { actions, today } = useTodayScreen();
  const hasNext = useHasNextBlock();
  const keepLearning = useUpNextLessons().length > 0;
  const restDay = today.session.minutes.dailyGoal === 0;

  return (
    <TodayStatusLine className={className} icon={<DoneMark />}>
      <TodayStatusSentence>
        {restDay ? t("You studied on your day off.") : t("You're done for today.")}
      </TodayStatusSentence>
      {(hasNext || keepLearning) && (
        <LearnLink
          className="text-muted-foreground hover:text-foreground font-medium underline underline-offset-2"
          href={actions.summaryHref}
          prefetch={false}
        >
          {t("See summary")}
        </LearnLink>
      )}
    </TodayStatusLine>
  );
}

function RestStatus({ className }: { className?: string }) {
  const t = useExtracted();
  const keepLearning = useUpNextLessons().length > 0;

  return (
    <TodayStatusLine className={className} icon={<MoonIcon />}>
      <TodayStatusSentence>{t("No study planned today.")}</TodayStatusSentence>
      <TodayStatusClause>
        {keepLearning
          ? t("Your next lessons are below if you want to study.")
          : t("Enjoy your day off!")}
      </TodayStatusClause>
    </TodayStatusLine>
  );
}

function WaitingStatus({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <TodayStatusLine className={className} icon={<Spinner />}>
      <TodayStatusSentence>{t("Getting today's lessons ready…")}</TodayStatusSentence>
    </TodayStatusLine>
  );
}

/**
 * Never a rest day or "nothing new" past the goal's date: the lessons left are still the plan's.
 */
function PastDateStatus({ className, lessons }: { className?: string; lessons: number }) {
  const pastDateText = usePastDateText();
  const { today } = useTodayScreen();
  const { left, sentence, title } = pastDateText({ isExam: today.goal.kind === "exam", lessons });

  return (
    <TodayStatusLine className={className} icon={<CalendarClockIcon />}>
      <TodayStatusSentence>{left ? title : sentence}</TodayStatusSentence>
      {left && <TodayStatusClause>{left}</TodayStatusClause>}
    </TodayStatusLine>
  );
}

export function TodayDayStatus({ className }: { className?: string }) {
  const t = useExtracted();
  const state = useDayState();
  const pastDate = useTodayPastDate();
  const { today } = useTodayScreen();

  const allSkipped = useAllBlocksSkipped();

  if (allSkipped) {
    return null;
  }

  if (pastDate) {
    return <PastDateStatus className={className} lessons={pastDate.lessons} />;
  }

  // A started day's lessons to come have their own row in its list, which says how they're doing.
  const listHolds = today.session.blocks.length > 0;

  switch (state) {
    case "done":
      return <DoneStatus className={className} />;
    case "waiting":
      return listHolds ? null : <WaitingStatus className={className} />;
    case "prepare":
      return listHolds ? null : (
        <TodayStatusLine className={className} icon={<ClockIcon />}>
          <TodayStatusSentence>{t("Today's lessons aren't ready yet.")}</TodayStatusSentence>
        </TodayStatusLine>
      );
    case "rest":
      return <RestStatus className={className} />;
    case "ahead":
      return (
        <TodayStatusLine className={className} icon={<SparklesIcon />}>
          <TodayStatusSentence>
            {today.progress?.status?.kind === "finished"
              ? t("You finished your plan.")
              : t("You're all caught up.")}
          </TodayStatusSentence>
        </TodayStatusLine>
      );
    case "underway":
      return null;
    default:
      return null;
  }
}
