"use client";

import { Spinner } from "@zoonk/ui/components/spinner";
import { CalendarClockIcon, ClockIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePastDateText } from "../plan/plan-status-label";
import { useTodayScreen } from "./today-context";
import { TodayStatusClause, TodayStatusLine, TodayStatusSentence } from "./today-status-line";
import { useAllBlocksSkipped, useDayState, useTodayPastDate } from "./use-today-copy";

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
    case "waiting":
      return listHolds ? null : <WaitingStatus className={className} />;
    case "prepare":
      return listHolds ? null : (
        <TodayStatusLine className={className} icon={<ClockIcon />}>
          <TodayStatusSentence>{t("Today's lessons aren't ready yet.")}</TodayStatusSentence>
        </TodayStatusLine>
      );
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
    case "done":
    case "rest":
    case "underway":
      return null;
    default:
      return null;
  }
}
