"use client";

import { isFullMeal } from "@zoonk/core/sessions/missions";
import { cn } from "@zoonk/ui/lib/utils";
import { ChartNoAxesColumnIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { BrainPowerAmount } from "../_components/brain-power-amount";
import { EnterLink } from "../_components/enter-button";
import { LessonAllowance } from "../_components/lesson-allowance";
import { AllowanceCells } from "../_components/limit-row";
import { useComesBackDay, useLimitLabels } from "../_components/limit-row-words";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { SheetRow } from "../_components/sheet-row";
import { StandingRowContent } from "../_components/standing-row";
import { useLearnRoutes } from "../learn-context";
import { MissionsSheet } from "../missions/missions-sheet";
import { getLessonAllowance } from "./today-cap";
import { useTodayScreen } from "./today-context";
import { MissionsFace } from "./today-missions-face";
import { TodayWeekSheet } from "./today-week-sheet";
import { useStanding } from "./use-standing";
import { useDayState } from "./use-today-copy";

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

/** Once the day is done, its summary leads the rows. */
function TodaySummaryRow() {
  const t = useExtracted();
  const { actions } = useTodayScreen();
  const state = useDayState();

  if (state !== "done") {
    return null;
  }

  return (
    <ListRowLink data-slot="today-summary-row" href={actions.summaryHref} prefetch={false}>
      <ListRowLeading>
        <ListRowIcon>
          <ChartNoAxesColumnIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{t("Today's summary")}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

function TodayMissionsRow() {
  const t = useExtracted();
  const { missions } = useTodayScreen();

  if (!missions || missions.missions.length === 0) {
    return null;
  }

  const won = isFullMeal(missions.missions) && missions.fullMeal.earned;

  return (
    <SheetRow
      icon={<MissionsFace />}
      title={won ? t("Missions done") : t("Missions")}
      trailing={<BrainPowerAmount earned={won} points={missions.fullMeal.bonus} />}
    >
      <MissionsSheet />
    </SheetRow>
  );
}

function TodayStandingRow() {
  const { today } = useTodayScreen();
  const standing = useStanding();
  const { days } = today.session.week;
  const localDate = days.find((day) => day.isToday)?.date ?? today.session.localDate;

  if (!standing || days.length === 0) {
    return null;
  }

  return (
    <SheetRow
      label={
        <StandingRowContent
          days={days}
          localDate={localDate}
          markedDate={today.weeklyActivities?.[0]?.date}
          standing={standing.kind}
        >
          {standing.title}
        </StandingRowContent>
      }
      title={standing.title}
    >
      <div className="flex flex-col gap-6">
        <TodayWeekSheet />
      </div>
    </SheetRow>
  );
}

/**
 * Where the learner stands, as rows: the limit that changes the day, the missions, the week. Today's
 * notice leads them, and joins their list when it's a row.
 */
export function TodayStatusRows({
  className,
  notice,
}: {
  className?: string;
  notice: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-7 has-data-[slot=suggestion-row]:gap-0", className)}>
      {notice}
      <ListGroup
        className="empty:hidden [[data-slot=today-notice]:has([data-slot=suggestion-row])+&]:border-t"
        data-slot="today-status"
      >
        <TodaySummaryRow />
        <TodayLimitRow />
        <TodayMissionsRow />
        <TodayStandingRow />
      </ListGroup>
    </div>
  );
}
