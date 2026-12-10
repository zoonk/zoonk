"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EnterLink } from "../_components/enter-button";
import { LessonAllowance } from "../_components/lesson-allowance";
import { AllowanceCells } from "../_components/limit-row";
import { useComesBackDay, useLimitLabels } from "../_components/limit-row-words";
import { ListGroup, ListRowIcon } from "../_components/list-group";
import { SheetRow } from "../_components/sheet-row";
import { WeekDaysRow } from "../_components/week-days-row";
import { useLearnRoutes } from "../learn-context";
import { MissionsRow } from "../missions/missions-row";
import { getLessonAllowance } from "./today-cap";
import { useTodayScreen } from "./today-context";
import { TodayWeekSheet } from "./today-week-sheet";

function useLessonsLeftWords() {
  const t = useExtracted();

  return (left: number): string =>
    t({
      description:
        "On Today's row of free lessons, beside their cells: how many are left, as in “2 left”.",
      message: "{count, plural, one {# left} other {# left}}",
      values: { count: left },
    });
}

/** The free lessons, from three left: cells, what's left or the day more come back. */
function TodayLimitRow() {
  const t = useExtracted();
  const { today } = useTodayScreen();
  const labels = useLimitLabels();
  const shown = getLessonAllowance(today);
  const leftWords = useLessonsLeftWords();
  const comesBack = useComesBackDay(shown?.limit ?? { status: "signUpRequired" });
  const routes = useLearnRoutes();

  if (!shown) {
    return null;
  }

  const when = shown.limit ? comesBack : leftWords(shown.allowance.left);

  return (
    <SheetRow
      footer={<EnterLink href={routes.upgrade}>{t("Subscribe")}</EnterLink>}
      icon={
        <ListRowIcon>
          <LockIcon />
        </ListRowIcon>
      }
      title={labels.freeLessons}
      trailing={
        <span className="flex items-center gap-3">
          <AllowanceCells allowance={shown.allowance} />
          {when && <span>{when}</span>}
        </span>
      }
    >
      <LessonAllowance allowance={shown.allowance} limit={shown.limit} />
    </SheetRow>
  );
}

/**
 * Where the learner stands, as rows: the limit on free lessons, the missions, the week. Today's
 * notice leads them, and joins their list when it's a row.
 */
export function TodayStatusRows({
  className,
  notice,
}: {
  className?: string;
  notice: React.ReactNode;
}) {
  const { actions, buddy, today } = useTodayScreen();

  return (
    <div className={cn("flex flex-col gap-7 has-data-[slot=suggestion-row]:gap-0", className)}>
      {notice}
      <ListGroup
        className="empty:hidden [[data-slot=today-notice]:has([data-slot=suggestion-row])+&]:border-t"
        data-slot="today-status"
      >
        <TodayLimitRow />
        <MissionsRow buddy={buddy} links={actions.missionLinks} missions={today.missions} />
        <WeekDaysRow days={today.week.days} today={today.week.today}>
          <TodayWeekSheet />
        </WeekDaysRow>
      </ListGroup>
    </div>
  );
}
