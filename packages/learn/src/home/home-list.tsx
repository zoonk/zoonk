"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type LearnQuietRow } from "@zoonk/core/view-models/learn/learn-contract";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { EnterLink } from "../_components/enter-button";
import { KindIcon } from "../_components/kind-tile";
import { LessonAllowance } from "../_components/lesson-allowance";
import { AllowanceCells } from "../_components/limit-row";
import { useComesBackDay, useLimitLabels } from "../_components/limit-row-words";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { ReturningRow } from "../_components/returning-row";
import { SheetRow } from "../_components/sheet-row";
import { StepStartRow } from "../_components/step-open-failed";
import { useQuestionCount } from "../_components/stop-copy";
import { useFocusOnRemovedControl } from "../_components/suggestion-focus";
import { SuggestionRows } from "../_components/suggestion-presentation";
import { WeekDaysSection } from "../_components/week-days-row";
import { usePageVisit } from "../_utils/use-page-visit";
import { useLearnRoutes } from "../learn-context";
import { MissionsRow } from "../missions/missions-row";
import { MissionsSection } from "../missions/missions-section";
import { DailyMissionsTomorrow, OnboardingMissionsRow } from "../missions/onboarding-missions-row";
import { PageMissionRow } from "../missions/page-mission-row";
import { WeekSheet } from "../week/week-sheet";
import { getLessonAllowance } from "./home-allowance";
import { HomeChangeNotice } from "./home-change-notice";
import { useHome } from "./home-context";
import { HomeExamChoice } from "./home-exam-choice";
import { HomeFocusTest } from "./home-focus-test";
import { HomeRebuild } from "./home-rebuild";

type QuietKind = LearnQuietRow["kind"];

/** What the plan needs from the learner, as opposed to something more to practice. */
type Decision = Extract<
  QuietKind,
  "examChoice" | "focusTest" | "rebuild" | "sourceChange" | "uploadRequest"
>;

const DECISIONS: ReadonlySet<QuietKind> = new Set<Decision>([
  "examChoice",
  "focusTest",
  "rebuild",
  "sourceChange",
  "uploadRequest",
]);

/** Its marks take the room of a lesson's picture, so every label on the page starts on one edge. */
const LIST_CLASS =
  "flex flex-col outline-none **:data-[slot=list-row-leading]:w-8 **:data-[slot=list-row-icon]:w-8";

const ROW_CLASS = "border-t empty:hidden";

/** Beside the stage a row's ring is as wide as the missions' marks, so their words start on one edge. */
const ASIDE_ROWS_CLASS = "empty:hidden **:data-[slot=missions-ring]:size-4";

function useLessonsLeftWords() {
  const t = useExtracted();

  return (left: number): string =>
    t({
      description:
        "On Learn's row of free lessons, beside their cells: how many are left, as in “2 left”.",
      message: "{count, plural, one {# left} other {# left}}",
      values: { count: left },
    });
}

/** The free lessons, from three left: cells, what's left or the day more come back. */
function AllowanceRow() {
  const t = useExtracted();
  const { learn } = useHome();
  const labels = useLimitLabels();
  const shown = getLessonAllowance(learn);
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

function MistakesRow({ stop }: { stop: GoalStop }) {
  const t = useExtracted();
  const questionCount = useQuestionCount();
  const open = useHome().actions.open(stop);
  const count = stop.questions ? questionCount(stop.questions) : null;

  const content = (
    <>
      <ListRowLeading>
        <KindIcon className="size-5" kind="mistakes" />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{t("Practice your mistakes")}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{stop.status === "active" ? t("Continue") : count}</ListRowTrailing>
      </ListRowBody>
    </>
  );

  return "href" in open ? (
    <ListRowLink href={open.href}>{content}</ListRowLink>
  ) : (
    <StepStartRow errorClassName="pl-11" start={open.start}>
      {content}
    </StepStartRow>
  );
}

/** One thing more to do beside the stage, never what's next. */
function PracticeRow({ quiet }: { quiet: LearnQuietRow }) {
  const { actions, hostRows } = useHome();

  switch (quiet.kind) {
    case "allowance":
      return <AllowanceRow />;
    case "mistakes":
      return quiet.stop && <MistakesRow stop={quiet.stop} />;
    case "pronunciation":
      return hostRows.pronunciation;
    case "returning":
      return quiet.stop && <ReturningRow open={actions.open(quiet.stop)} stop={quiet.stop} />;
    case "examChoice":
    case "focusTest":
    case "rebuild":
    case "sourceChange":
    case "uploadRequest":
      return null;
    default:
      return quiet.kind satisfies never;
  }
}

/**
 * The decision follows the page's latest read until the learner touches it; from then on it stays
 * for the visit, so answering it shows what the answer did.
 */
function useShownDecision(picked: Decision | null) {
  const { visit } = usePageVisit();
  const [held, setHeld] = useState<{ kind: Decision; visit: number } | null>(null);
  const kind = held?.visit === visit ? held.kind : picked;

  const hold = () => {
    if (kind !== null && held?.visit !== visit) {
      setHeld({ kind, visit });
    }
  };

  return { hold, kind, visit };
}

function DecisionOfKind({ kind }: { kind: Decision }) {
  const { hostRows, learn } = useHome();

  switch (kind) {
    case "examChoice":
      return <HomeExamChoice />;
    case "focusTest":
      return <HomeFocusTest />;
    case "rebuild":
      return <HomeRebuild />;
    case "sourceChange":
      return learn.sourceChange && <HomeChangeNotice message={learn.sourceChange} />;
    case "uploadRequest":
      return hostRows.uploadRequest;
    default:
      return kind satisfies never;
  }
}

function isDecision(kind: QuietKind | undefined): kind is Decision {
  return kind !== undefined && DECISIONS.has(kind);
}

/** One that goes away while it holds focus, such as when dismissed, hands focus to the page. */
function HomeDecision({ fallbackFocus }: { fallbackFocus: React.RefObject<HTMLElement | null> }) {
  const quiet = useHome().learn.quiet?.kind;
  const { hold, kind, visit } = useShownDecision(isDecision(quiet) ? quiet : null);
  const slot = useRef<HTMLDivElement>(null);

  useFocusOnRemovedControl(slot, () => fallbackFocus.current);

  return (
    <div className={ROW_CLASS} data-slot="home-decision" onClickCapture={hold} ref={slot}>
      <SuggestionRows value>{kind && <DecisionOfKind key={visit} kind={kind} />}</SuggestionRows>
    </div>
  );
}

/** The onboarding missions while they last, the day they end, then the day's three. */
function HomeMissions({ full = false }: { full?: boolean }) {
  const { actions, buddy, learn } = useHome();
  const missions = { buddy, links: actions.missionLinks, missions: learn.missions };
  const onboarding = actions.missionLinks.onboarding;

  if (learn.onboardingMissions && onboarding) {
    const row = (
      <OnboardingMissionsRow buddy={buddy} links={onboarding} missions={learn.onboardingMissions} />
    );

    return full ? <ListGroup className={ASIDE_ROWS_CLASS}>{row}</ListGroup> : row;
  }

  if (learn.dailyMissionsTomorrow) {
    return full ? (
      <ListGroup>
        <DailyMissionsTomorrow />
      </ListGroup>
    ) : (
      <DailyMissionsTomorrow />
    );
  }

  return full ? <MissionsSection {...missions} /> : <MissionsRow {...missions} />;
}

/** Filling one's own page. It follows the missions, so they never move when it leaves. */
function HomePageMission() {
  const { actions, learn, person } = useHome();

  return (
    learn.pageMission && (
      <PageMissionRow links={actions.pageMission} mission={learn.pageMission} person={person} />
    )
  );
}

/**
 * What else there is to do, under the stage and always in one order, so nothing moves when a row
 * leaves: a decision the plan needs, the missions, one's own page, then one more at most.
 */
export function HomeList({
  news,
  unfinishedGoal,
}: {
  /** Something new from outside the plan, when nothing of its own is offered. */
  news?: React.ReactNode;
  /** A goal the learner typed and hasn't confirmed. */
  unfinishedGoal?: React.ReactNode;
}) {
  const { quiet } = useHome().learn;
  const list = useRef<HTMLDivElement>(null);

  return (
    <div className={LIST_CLASS} data-slot="home-list" ref={list} tabIndex={-1}>
      <div className="border-t not-has-[>:not(template)]:hidden">{unfinishedGoal}</div>
      <HomeDecision fallbackFocus={list} />
      <div className={`${ROW_CLASS} min-[72rem]:hidden`} data-slot="home-missions">
        <HomeMissions />
      </div>
      <div className={`${ROW_CLASS} min-[72rem]:hidden`} data-slot="home-page-mission">
        <HomePageMission />
      </div>
      <div className={ROW_CLASS} data-slot="home-practice">
        {quiet ? <PracticeRow quiet={quiet} /> : news}
      </div>
    </div>
  );
}

/** Beside the stage where there's room: the missions in full, one's own page, then the week. */
export function HomeAside() {
  const { actions, learn } = useHome();
  const { days, today } = learn.week;

  return (
    <>
      <HomeMissions full />
      <ListGroup className={ASIDE_ROWS_CLASS}>
        <HomePageMission />
      </ListGroup>
      <WeekDaysSection days={days} today={today}>
        <WeekSheet
          collectionHref={actions.collectionHref}
          readWeeklyRecap={actions.readWeeklyRecap}
          week={learn.week}
        />
      </WeekDaysSection>
    </>
  );
}
