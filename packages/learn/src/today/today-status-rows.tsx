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
import { WeekDaysRow, WeekDaysSection } from "../_components/week-days-row";
import { useLearnRoutes } from "../learn-context";
import { MissionsRow } from "../missions/missions-row";
import { MissionsSection } from "../missions/missions-section";
import { DailyMissionsTomorrow, OnboardingMissionsRow } from "../missions/onboarding-missions-row";
import { PageMissionRow } from "../missions/page-mission-row";
import { getLessonAllowance } from "./today-cap";
import { useTodayScreen } from "./today-context";
import { TodayWeekSheet } from "./today-week-sheet";

const STATUS_LIST_CLASS =
  "empty:hidden [[data-slot=today-notice]:has([data-slot=suggestion-row])+&]:border-t";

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
      footer={routes.upgrade && <EnterLink href={routes.upgrade}>{t("Subscribe")}</EnterLink>}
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

/** The onboarding missions while they last, and the day they end. */
function TodayOnboarding() {
  const { actions, buddy, today } = useTodayScreen();
  const links = actions.missionLinks.onboarding;

  if (today.onboardingMissions && links) {
    return (
      <OnboardingMissionsRow buddy={buddy} links={links} missions={today.onboardingMissions} />
    );
  }

  return today.dailyMissionsTomorrow && <DailyMissionsTomorrow />;
}

function TodayPageMission() {
  const { actions, person, today } = useTodayScreen();

  return (
    today.pageMission && (
      <PageMissionRow links={actions.pageMission} mission={today.pageMission} person={person} />
    )
  );
}

/** One's own page and the onboarding missions, then the day's three, which the read empties before. */
function TodayMissions({ full }: { full: boolean }) {
  const { actions, buddy, today } = useTodayScreen();
  const missions = { buddy, links: actions.missionLinks, missions: today.missions };

  const rows = (
    <>
      <TodayPageMission />
      <TodayOnboarding />
    </>
  );

  return full ? (
    <>
      <ListGroup className="empty:hidden">{rows}</ListGroup>
      <MissionsSection {...missions} />
    </>
  ) : (
    <>
      {rows}
      <MissionsRow {...missions} />
    </>
  );
}

export function TodayStatusRows({ notice }: { notice: React.ReactNode }) {
  const { today } = useTodayScreen();
  const { days, today: localDate } = today.week;

  return (
    <div className="flex flex-col gap-7 has-data-[slot=suggestion-row]:gap-0 min-[72rem]:gap-9 min-[72rem]:has-data-[slot=suggestion-row]:gap-9">
      {notice}
      <ListGroup className={cn(STATUS_LIST_CLASS, "min-[72rem]:hidden")} data-slot="today-status">
        <TodayLimitRow />
        <TodayMissions full={false} />
        <WeekDaysRow days={days} today={localDate}>
          <TodayWeekSheet />
        </WeekDaysRow>
      </ListGroup>
      <div className="flex flex-col gap-9 max-[72rem]:hidden" data-slot="today-status-full">
        <ListGroup className="empty:hidden">
          <TodayLimitRow />
        </ListGroup>
        <TodayMissions full />
        <WeekDaysSection days={days} today={localDate}>
          <TodayWeekSheet />
        </WeekDaysSection>
      </div>
    </div>
  );
}
