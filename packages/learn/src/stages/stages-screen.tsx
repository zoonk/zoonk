"use client";

import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type GoalStages } from "@zoonk/core/plans/stage-contract";
import { useEffect, useLayoutEffect, useState } from "react";
import { useOpeningDay } from "../_components/comes-back-words";
import { Page } from "../_components/page";
import { PageHasMainAction } from "../_components/suggestion";
import { usePoll } from "../_utils/use-poll";
import { type AlphabetLink, AlphabetRow } from "../language/units/alphabet-row";
import { useLearnAnalytics } from "../learn-context";
import { PlanExamOverBar } from "../plan/exam-over-actions";
import { hasPlanChoices } from "../plan/has-plan-choices";
import {
  type PlanActions,
  type PlanGoal,
  PlanScreenProvider,
  type PlanTutor,
  usePlanScreen,
} from "../plan/plan-context";
import { PlanEditor } from "../plan/plan-editor";
import { ExamDateSheet } from "../plan/plan-exam-date";
import { FocusSheet } from "../plan/plan-focus";
import { PlanPlacementTest } from "../plan/plan-placement-test";
import { PlanSuggestionProvider } from "../plan/plan-suggestion";
import { type PlanEnd } from "../plan/plan-suggestion-context";
import { type WeekSheetProps } from "../week/week-sheet";
import { ChaptersSheet } from "./chapters-sheet";
import { GoalMenuDialogs, type GoalStatusControl, useGoalMenu } from "./goal-actions";
import { type PlanChapter } from "./plan-chapters";
import { ResumeGoalBar } from "./resume-goal-bar";
import { SkippedSheet } from "./skipped-sheet";
import { type StageFilter, StageFilters } from "./stage-filters";
import { type SentStageRow, readSentStageRow } from "./stage-rows";
import { StagesBar } from "./stages-bar";
import { type StagesLinks, getPlanLibraryCourse } from "./stages-links";
import { AdjustPlanButton, StagesMenu, type StagesSheet } from "./stages-menu";
import { StagesPath } from "./stages-path";
import { StagesWeekSheet } from "./stages-week-sheet";
import { type GoalStanding } from "./standing-sheet";

export type { PlanEnd } from "../plan/plan-suggestion-context";
export type { GoalStanding } from "./standing-sheet";
export type { GoalStatusControl, GoalStatusOutcome } from "./goal-actions";
export type { StageFilter } from "./stage-filters";
export type { StagesLinks } from "./stages-links";

const OUTLINE_REFRESH_MS = 10_000;

type StagesAlphabet = { link: AlphabetLink; onSkip: () => Promise<boolean> };

/** Open on arrival when the address asks for it, then as the learner leaves it. */
function usePlanEditor(arrival: boolean) {
  const [isOpen, setIsOpen] = useState<boolean | null>(null);

  // Activity keeps state while the page hides, so a later arrival starts from its requested view.
  useLayoutEffect(() => () => setIsOpen(null), []);

  return { isOpen: isOpen ?? arrival, open: () => setIsOpen(true), setIsOpen };
}

/** The chapters on arrival when the address asks for them, then what the learner opens. */
function useOpenSheet(opensChapters: boolean) {
  const [sheet, setSheet] = useState<StagesSheet | null | undefined>();

  // As the editor's: a later arrival starts from its requested view.
  useLayoutEffect(() => () => setSheet(undefined), []);

  const arrived = opensChapters ? ("chapters" as const) : null;
  return [sheet === undefined ? arrived : sheet, setSheet] as const;
}

function useIsExamOver(): boolean {
  const { examDate, keepsStudying, state } = usePlanScreen().plan;
  const hasEnded = useOpeningDay(examDate?.overAt ?? null) === "open";

  return state === null && !keepsStudying && (examDate?.over === true || hasEnded);
}

/** A paused goal's bar resumes it; an exam that's over asks whether to keep studying. */
function useBottomBar(goalStatus: GoalStatusControl | null): React.ReactNode {
  const isExamOver = useIsExamOver();

  if (goalStatus?.status === "paused") {
    return (
      <ResumeGoalBar
        activeGoals={goalStatus.activeGoals}
        limited={goalStatus.limited}
        onResume={() => goalStatus.onSetStatus("active")}
      />
    );
  }

  return goalStatus && isExamOver ? <PlanExamOverBar goalStatus={goalStatus} /> : null;
}

/** What the menu and the goal's flag open over the page, one at a time. */
function StagesSheets({
  chapters,
  links,
  onChange,
  sheet,
  week,
}: Pick<StagesBodyProps, "chapters" | "links" | "week"> & {
  onChange: (sheet: StagesSheet | null) => void;
  sheet: StagesSheet | null;
}) {
  const sheetProps = (name: StagesSheet) => ({
    onOpenChange: (open: boolean) => onChange(open ? name : null),
    open: sheet === name,
  });

  return (
    <>
      <ChaptersSheet chapters={chapters ?? []} links={links} {...sheetProps("chapters")} />
      <ExamDateSheet {...sheetProps("examDate")} />
      <SkippedSheet {...sheetProps("skipped")} />
      <StagesWeekSheet {...sheetProps("week")} week={week} />
    </>
  );
}

type StagesBodyProps = {
  alphabet: StagesAlphabet | null;
  /** The plan's chapters, for a goal without pages for its subjects, which list them. */
  chapters: readonly PlanChapter[] | null;
  end: PlanEnd;
  filters: readonly StageFilter[];
  goalStatus: GoalStatusControl | null;
  links: StagesLinks;
  onPickSubject: (key: string | null) => void;
  openAdjust: boolean;
  openChapters: boolean;
  stages: Pick<GoalStages, "progress"> & { rows: readonly SentStageRow[] };
  standing: GoalStanding | null;
  /** The key of the one subject shown. */
  subject: string | null;
  /** The goal's own week. */
  week: WeekSheetProps;
};

function StagesBody({
  alphabet,
  chapters,
  end,
  filters,
  goalStatus,
  links,
  onPickSubject,
  openAdjust,
  openChapters,
  stages,
  standing,
  subject,
  week,
}: StagesBodyProps) {
  const { goal, plan } = usePlanScreen();
  const [sheet, setSheet] = useOpenSheet(openChapters);
  const bottomBar = useBottomBar(goalStatus);
  const canAdjust = hasPlanChoices(plan);
  const editor = usePlanEditor(openAdjust);
  const goalMenu = useGoalMenu(goalStatus);
  const rows = stages.rows.map((row) => readSentStageRow(row));
  const course = getPlanLibraryCourse(plan);
  const filter = filters.find(({ key, share }) => key === subject && share !== null) ?? null;
  const hasChapters = Boolean(chapters?.length || plan.productCourses?.length);

  return (
    <PlanSuggestionProvider host={{ ...end, courseHref: links.course }}>
      <div className="flex w-full min-w-0 flex-1 flex-col" data-slot="stages">
        <StagesBar
          goalTitle={goal.displayName}
          levelTest={
            <PlanPlacementTest
              levelTestHref={links.levelTest}
              placementTestHref={links.placementTest}
            />
          }
          progress={stages.progress}
          standing={standing}
          under={
            filters.length > 1 && (
              <StageFilters
                current={filter?.key ?? null}
                filters={filters}
                links={links}
                onPick={onPickSubject}
              />
            )
          }
        >
          {canAdjust && <AdjustPlanButton onAdjust={editor.open} />}
          <StagesMenu
            certificates={end.certificates?.view ?? null}
            courseHref={course && links.course(course)}
            goal={goalMenu}
            hasChapters={hasChapters}
            links={links}
            onAdjust={canAdjust ? editor.open : null}
            onOpen={setSheet}
          />
        </StagesBar>

        <Page className="gap-4" measure="column">
          {alphabet && <AlphabetRow alphabet={alphabet.link} onSkip={alphabet.onSkip} />}

          {/* The bottom bar is the page's own main action; without it, a suggestion's answer is the one. */}
          <PageHasMainAction value={bottomBar !== null}>
            <StagesPath
              links={links}
              onOpenDate={() => setSheet("examDate")}
              stages={rows}
              subject={filter?.name ?? null}
            />
          </PageHasMainAction>
        </Page>

        {bottomBar}
      </div>

      <StagesSheets
        chapters={chapters}
        links={links}
        onChange={setSheet}
        sheet={sheet}
        week={week}
      />
      {canAdjust && <PlanEditor onOpenChange={editor.setIsOpen} open={editor.isOpen} />}
      <GoalMenuDialogs goalTitle={goal.displayName} menu={goalMenu} />
    </PlanSuggestionProvider>
  );
}

function ArrivalFocusSheet({ goalName }: { goalName?: string }) {
  const { isOpen, setIsOpen } = usePlanEditor(true);
  return <FocusSheet goalName={goalName} open={isOpen} onOpenChange={setIsOpen} />;
}

/** Another goal's focus, chosen over the stages of the learner's own. */
export function StagesFocus(props: {
  actions: PlanActions;
  focusTestHref: string;
  goal: PlanGoal;
  plan: Omit<PlanPathView, "stages">;
}) {
  return (
    <PlanScreenProvider value={{ ...props, shareHref: "" }}>
      <ArrivalFocusSheet goalName={props.goal.displayName} />
    </PlanScreenProvider>
  );
}

function useStagesViewed() {
  const analytics = useLearnAnalytics();

  useEffect(() => {
    analytics.track({ name: "Stages Viewed" });
  }, [analytics]);
}

export function StagesScreen({
  actions,
  goal,
  openFocus = false,
  outliningNext,
  plan,
  refresh,
  shareHref,
  tutor,
  ...body
}: StagesBodyProps & {
  actions: PlanActions;
  goal: PlanGoal;
  openFocus?: boolean;
  outliningNext: boolean;
  plan: Omit<PlanPathView, "stages">;
  refresh: () => unknown;
  shareHref: string;
  tutor?: PlanTutor;
}) {
  useStagesViewed();

  usePoll({
    active: outliningNext,
    intervalMs: OUTLINE_REFRESH_MS,
    onPoll: refresh,
    startNow: false,
  });

  return (
    <PlanScreenProvider
      value={{
        actions,
        focusTestHref: body.links.focusTest,
        goal,
        paused: body.goalStatus?.status === "paused",
        plan,
        shareHref,
        tutor,
      }}
    >
      <StagesBody {...body} />
      {openFocus && <ArrivalFocusSheet />}
    </PlanScreenProvider>
  );
}
