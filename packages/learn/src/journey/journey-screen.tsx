"use client";

import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { useExtracted } from "next-intl";
import { type ComponentProps, useLayoutEffect, useState } from "react";
import { useOpeningDay } from "../_components/comes-back-words";
import { Page } from "../_components/page";
import { PageHasMainAction } from "../_components/suggestion";
import { usePoll } from "../_utils/use-poll";
import { CourseReleaseLabel } from "../course/course-release-label";
import { type AlphabetLink } from "../language/units/alphabet-row";
import { PlanBuddyProposals } from "../plan/buddy-proposals";
import { PlanExamOverBar } from "../plan/exam-over-actions";
import {
  type PlanActions,
  type PlanGoal,
  PlanScreenProvider,
  type PlanTutor,
  usePlanScreen,
} from "../plan/plan-context";
import { PlanEditor } from "../plan/plan-editor";
import { type PlanEditorSection, hasPlanChoices } from "../plan/plan-editor-sections";
import { FocusSheet } from "../plan/plan-focus";
import { PlanFocusTest } from "../plan/plan-focus-test";
import { PlanPlacementTest, usePlacementTestRow } from "../plan/plan-placement-test";
import { PlanRebuildNotice } from "../plan/plan-rebuild-notice";
import { PlanSuggestionProvider, PlanSuggestionSlot } from "../plan/plan-suggestion";
import { type PlanEnd } from "../plan/plan-suggestion-context";
import { PlanTestedOutChange } from "../plan/tested-out-change-card";
import { PageWithAside } from "../shell/learn-shell";
import { SyllabusSection } from "../syllabus/syllabus-section";
import { type SyllabusSectionView } from "../syllabus/syllabus-section-view";
import { WorldRow } from "../worlds/world-row";
import { GoalMenuDialogs, type GoalStatusControl, useGoalMenu } from "./goal-actions";
import { type JourneyPathLinks, getPlanLibraryCourse } from "./journey-links";
import { AdjustPlanButton, JourneyMenu } from "./journey-menu";
import { PendingRedoSection } from "./path-rows";
import { PlanHeader } from "./plan-header";
import { MoreSection, PathSection, ProductCourses } from "./plan-sections";
import { PlanSkipped } from "./plan-skipped";
import { PlanSummary } from "./plan-summary";
import { ResumeGoalBar } from "./resume-goal-bar";
import { type JourneyStanding } from "./standing-sheet";

export type { PlanEnd } from "../plan/plan-suggestion-context";
export type {
  PathChangePreview,
  PlanActions,
  PlanChangeReply,
  PlanDecideReply,
  PlanTutor,
} from "../plan/plan-context";
export type { JourneyStanding } from "./standing-sheet";
export type JourneyWorld = ComponentProps<typeof WorldRow>;

const NO_WORLDS: readonly JourneyWorld[] = [];
export type { GoalStatusControl, GoalStatusOutcome } from "./goal-actions";

const OUTLINE_REFRESH_MS = 10_000;

const IN_ASIDE_CLASS = "hidden min-[72rem]:flex";

export type JourneyLinks = JourneyPathLinks & {
  course: (course: { brandSlug: string; courseSlug: string }) => string;
  focusTest: string;
  lessons: string | null;
  levelTest: string;
  placementTest: string;
  mindMaps: string | null;
  mocks: string | null;
  subject: (key: string) => string;
};

type JourneyAlphabet = { link: AlphabetLink; onSkip: () => Promise<boolean> };

function usePlanEditor(arrival: boolean | PlanEditorSection) {
  const at = typeof arrival === "string" ? arrival : null;
  const arrived = { open: arrival !== false, section: at };
  const [editor, setEditor] = useState<typeof arrived | null>(null);

  // Activity keeps state while the page hides, so a later arrival starts from its requested view.
  useLayoutEffect(() => () => setEditor(null), []);

  return {
    editor: editor ?? arrived,
    open: (section: PlanEditorSection | null = null) => setEditor({ open: true, section }),
    setOpen: (open: boolean) => setEditor({ open, section: (editor ?? arrived).section }),
  };
}

function JourneyBody({
  alphabet,
  end,
  goalStatus,
  links,
  openAdjust,
  standing,
  syllabus,
  worlds,
}: {
  alphabet: JourneyAlphabet | null;
  end: PlanEnd;
  goalStatus: GoalStatusControl | null;
  links: JourneyLinks;
  openAdjust: boolean | PlanEditorSection;
  standing: JourneyStanding | null;
  syllabus: SyllabusSectionView | null;
  worlds: readonly JourneyWorld[];
}) {
  const t = useExtracted();
  const { goal, plan } = usePlanScreen();
  const reachedEnd = useOpeningDay(plan.examDate?.overAt ?? null) === "open";

  const examOver =
    plan.state === null && !plan.keepsStudying && (plan.examDate?.over === true || reachedEnd);

  const canAdjust = hasPlanChoices(plan);
  const editor = usePlanEditor(openAdjust);
  const goalMenu = useGoalMenu(goalStatus);
  const course = getPlanLibraryCourse(plan);
  const courseHref = course && links.course(course);

  const placementTest = usePlacementTestRow();
  const hasTestRow = placementTest !== null || plan.focusTest !== null;

  const testRow = (
    <PlanPlacementTest levelTestHref={links.levelTest} placementTestHref={links.placementTest} />
  );

  const release = plan.productCourses?.find(
    (product) => product.courseId === plan.course?.courseId,
  )?.release;

  const tests = (
    <>
      <PlanFocusTest />
      {testRow}
    </>
  );

  const summary = (className: string, suggestion?: React.ReactNode) => (
    <PlanSummary
      className={className}
      examHref={links.exam}
      levelTest={placementTest?.kind === "language" && !placementTest.result && testRow}
      onAdjust={editor.open}
      standing={standing}
      suggestion={suggestion}
    />
  );

  // The bottom bar is the page's own main action; without it, a suggestion's answer is the one.
  const hasMainAction = goalStatus !== null && (goalStatus.status === "paused" || examOver);

  return (
    <PlanSuggestionProvider host={{ ...end, courseHref: links.course }}>
      <PageWithAside
        aside={
          <>
            {summary(IN_ASIDE_CLASS)}
            <PageHasMainAction value={hasMainAction}>
              <PlanSuggestionSlot className="hidden min-[72rem]:block" />
            </PageHasMainAction>
            <MoreSection hasChildren={hasTestRow || worlds.length > 0} links={links}>
              {worlds.map((world) => (
                <WorldRow key={world.href} {...world} />
              ))}
              {tests}
            </MoreSection>
          </>
        }
        asideClassName="sm:max-[72rem]:grid sm:max-[72rem]:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] sm:max-[72rem]:items-start sm:max-[72rem]:gap-x-10"
        asideLabel={t("Your plan at a glance")}
        bottomBar={goalStatus && <JourneyBottomBar examOver={examOver} goalStatus={goalStatus} />}
      >
        <Page data-slot="journey">
          <PlanHeader subtitle={release && <CourseReleaseLabel release={release} />}>
            {canAdjust && <AdjustPlanButton onAdjust={() => editor.open()} />}
            <JourneyMenu courseHref={courseHref} examHref={links.exam} goal={goalMenu} />
          </PlanHeader>

          <PlanRebuildNotice />
          <PlanBuddyProposals />
          <PlanTestedOutChange />

          <div className="flex flex-col gap-4 empty:hidden min-[72rem]:hidden">
            {summary("", <PlanSuggestionSlot />)}
          </div>

          <PendingRedoSection />
          <ProductCourses links={links} />

          {plan.stages.length > 0 && <PathSection alphabet={alphabet} links={links} />}

          {syllabus && (
            <SyllabusSection
              choices={plan.examChoices}
              subjectHref={links.subject}
              syllabus={syllabus}
            />
          )}

          <PlanSkipped />
        </Page>

        {canAdjust && (
          <PlanEditor
            onOpenChange={editor.setOpen}
            open={editor.editor.open}
            section={editor.editor.section}
          />
        )}
        <GoalMenuDialogs goalTitle={goal.displayName} menu={goalMenu} />
      </PageWithAside>
    </PlanSuggestionProvider>
  );
}

function ArrivalFocusSheet({ goalName }: { goalName?: string }) {
  const { editor, setOpen } = usePlanEditor(true);
  return <FocusSheet goalName={goalName} open={editor.open} onOpenChange={setOpen} />;
}

export function JourneyFocus(props: {
  actions: PlanActions;
  focusTestHref: string;
  goal: PlanGoal;
  plan: PlanPathView;
}) {
  return (
    <PlanScreenProvider value={{ ...props, shareHref: "" }}>
      <ArrivalFocusSheet goalName={props.goal.displayName} />
    </PlanScreenProvider>
  );
}

export function JourneyScreen({
  actions,
  alphabet = null,
  end,
  goal,
  goalStatus = null,
  links,
  openAdjust = false,
  openFocus = false,
  outliningNext,
  plan,
  refresh,
  shareHref,
  standing,
  syllabus = null,
  tutor,
  worlds = NO_WORLDS,
}: {
  actions: PlanActions;
  alphabet?: JourneyAlphabet | null;
  end: PlanEnd;
  goal: PlanGoal;
  goalStatus?: GoalStatusControl | null;
  links: JourneyLinks;
  openAdjust?: boolean | PlanEditorSection;
  openFocus?: boolean;
  outliningNext: boolean;
  plan: PlanPathView;
  refresh: () => unknown;
  shareHref: string;
  standing: JourneyStanding | null;
  syllabus?: SyllabusSectionView | null;
  tutor?: PlanTutor;
  /** Worlds with a commitment still running, such as installments. */
  worlds?: readonly JourneyWorld[];
}) {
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
        focusTestHref: links.focusTest,
        goal,
        paused: goalStatus?.status === "paused",
        plan,
        shareHref,
        tutor,
      }}
    >
      <JourneyBody
        alphabet={alphabet}
        end={end}
        goalStatus={goalStatus}
        links={links}
        openAdjust={openAdjust}
        standing={standing}
        syllabus={syllabus}
        worlds={worlds}
      />
      {openFocus && <ArrivalFocusSheet />}
    </PlanScreenProvider>
  );
}

/** A paused goal's bar resumes it; an exam that's over asks whether to keep studying. */
function JourneyBottomBar({
  examOver,
  goalStatus,
}: {
  examOver: boolean;
  goalStatus: GoalStatusControl;
}) {
  if (goalStatus.status === "paused") {
    return (
      <ResumeGoalBar
        activeGoals={goalStatus.activeGoals}
        limited={goalStatus.limited}
        onResume={() => goalStatus.onSetStatus("active")}
      />
    );
  }

  return examOver ? <PlanExamOverBar goalStatus={goalStatus} /> : null;
}
