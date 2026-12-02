"use client";

import { isFullMeal } from "@zoonk/core/sessions/missions";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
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
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { StandingRow } from "../_components/standing-row";
import { useLearnRoutes } from "../learn-context";
import { MissionsSheet } from "../missions/missions-sheet";
import { getLessonAllowance } from "./today-cap";
import { useTodayScreen } from "./today-context";
import { MissionsFace } from "./today-missions-face";
import { TodayWeekSheet } from "./today-week-sheet";
import { useStanding } from "./use-standing";
import { useDayState } from "./use-today-copy";

/** A row that opens a sheet: the row is the sheet's trigger, and the sheet is titled by its row. */
export function SheetRow({
  children,
  footer,
  row,
  title,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
  row: React.ReactElement;
  title: React.ReactNode;
}) {
  return (
    <Drawer>
      <DrawerTrigger render={row} />
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">{children}</DrawerContent>
        {footer && <DrawerFooter>{footer}</DrawerFooter>}
      </DrawerPopup>
    </Drawer>
  );
}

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
export function TodayLimitRow() {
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

  const label = labels.freeLessons;

  const when = shown.limit ? comesBack : leftWords(shown.allowance.left);

  return (
    <SheetRow
      footer={<EnterLink href={routes.upgrade}>{t("Subscribe")}</EnterLink>}
      row={
        <ListRowButton data-slot="today-limit-row">
          <ListRowLeading>
            <ListRowIcon>
              <LockIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="shrink-0 gap-3">
            <AllowanceCells allowance={shown.allowance} />
            {when && <span>{when}</span>}
          </ListRowTrailing>
        </ListRowButton>
      }
      title={label}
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

export function TodayMissionsRow() {
  const t = useExtracted();
  const { missions } = useTodayScreen();

  if (!missions || missions.missions.length === 0) {
    return null;
  }

  const won = isFullMeal(missions.missions) && missions.fullMeal.earned;
  const title = won ? t("Missions done") : t("Missions");

  return (
    <SheetRow
      title={t("Today's missions")}
      row={
        <ListRowButton data-slot="today-missions-row">
          <ListRowLeading>
            <MissionsFace />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="shrink-0">
            <BrainPowerAmount earned={won} points={missions.fullMeal.bonus} />
          </ListRowTrailing>
        </ListRowButton>
      }
    >
      <MissionsSheet />
    </SheetRow>
  );
}

export function TodayStandingRow() {
  const { today } = useTodayScreen();
  const standing = useStanding();
  const { days } = today.session.week;
  const localDate = days.find((day) => day.isToday)?.date ?? today.session.localDate;

  if (!standing || days.length === 0) {
    return null;
  }

  return (
    <SheetRow
      title={standing.title}
      row={
        <StandingRow
          data-slot="today-standing-row"
          days={days}
          localDate={localDate}
          markedDate={today.weeklyActivities?.[0]?.date}
          standing={standing.kind}
        >
          {standing.title}
        </StandingRow>
      }
    >
      <TodayWeekSheet />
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
