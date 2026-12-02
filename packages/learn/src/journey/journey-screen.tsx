"use client";

import { type PlanView } from "@zoonk/core/plans/plan-view-contract";
import { useExtracted } from "next-intl";
import { useLayoutEffect, useState } from "react";
import { Page } from "../_components/page";
import { PageHasMainAction } from "../_components/suggestion";
import { usePoll } from "../_utils/use-poll";
import { type AlphabetLink } from "../language/units/alphabet-row";
import { PlanExamOverBar } from "../plan/exam-over-actions";
import {
  type PlanActions,
  type PlanGoal,
  PlanScreenProvider,
  type PlanTutor,
  usePlanScreen,
} from "../plan/plan-context";
import { PlanEditor } from "../plan/plan-editor";
import { type PlanEditorSection } from "../plan/plan-editor-sections";
import { PlanFocusTest } from "../plan/plan-focus-test";
import { PlanPlacementTest } from "../plan/plan-placement-test";
import { PlanRebuildNotice } from "../plan/plan-rebuild-notice";
import { PlanSheetHosts } from "../plan/plan-sheet-hosts";
import { PlanSuggestionProvider, PlanSuggestionSlot } from "../plan/plan-suggestion";
import { type PlanEnd } from "../plan/plan-suggestion-context";
import { PlanTestedOutChange } from "../plan/tested-out-change-card";
import { PageWithAside } from "../shell/learn-shell";
import { SyllabusSection, hasSyllabusSection } from "../syllabus/syllabus-section";
import { type SyllabusSectionView } from "../syllabus/syllabus-section-view";
import { GoalMenuDialogs, type GoalStatusControl, useGoalMenu } from "./goal-actions";
import { type JourneyPathLinks, getPlanLibraryCourse } from "./journey-links";
import { AdjustPlanButton, JourneyMenu } from "./journey-menu";
import { PendingRedoSection } from "./journey-phase-events";
import { PlanHeader } from "./plan-header";
import { MoreSection, PathSection, PhasesSheet } from "./plan-sections";
import { PlanSummary } from "./plan-summary";
import { ResumeGoalBar } from "./resume-goal-bar";
import { type JourneyStanding } from "./standing-sheet";

export type { PlanEnd } from "../plan/plan-suggestion-context";
export type { PlanActions, PlanChangeReply, PlanTutor } from "../plan/plan-context";
export type { JourneyStanding } from "./standing-sheet";
export type { GoalStatusControl, GoalStatusOutcome } from "./goal-actions";
export type { StudyNext } from "./study-next";

const WRITING_REFRESH_MS = 10_000;

const IN_ASIDE_CLASS = "hidden min-[72rem]:flex";

export type JourneyLinks = JourneyPathLinks & {
  completedLessons: string | null;
  course: (course: { brandSlug: string; courseSlug: string }) => string;
  focusTest: string;
  levelTest: string;
  logbook: string | null;
  placementTest: string;
  mindMaps: string | null;
  mocks: string | null;
  savedLessons: string | null;
  subject: (key: string) => string;
};

type JourneyAlphabet = { link: AlphabetLink; onSkip: () => Promise<boolean> };

/** Far topics aren't being written, so reading them again would change nothing. */
function isPhaseBeingWritten(plan: PlanView): boolean {
  return plan.phases.some(
    (phase) =>
      phase.state === "current" &&
      phase.chapters.some((chapter) => chapter.writing && !chapter.far),
  );
}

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
}: {
  alphabet: JourneyAlphabet | null;
  end: PlanEnd;
  goalStatus: GoalStatusControl | null;
  links: JourneyLinks;
  openAdjust: boolean | PlanEditorSection;
  standing: JourneyStanding | null;
  syllabus: SyllabusSectionView | null;
}) {
  const t = useExtracted();
  const { goal, paused, plan } = usePlanScreen();
  const editor = usePlanEditor(openAdjust);
  const [phasesOpen, setPhasesOpen] = useState(false);
  const goalMenu = useGoalMenu(goalStatus);
  const course = getPlanLibraryCourse(plan);
  const courseHref = course && links.course(course);
  const structure = hasSyllabusSection(syllabus) ? syllabus : null;

  const hasTestRow = Boolean(plan.focusTest || plan.placementTest);

  const focusTest = (
    <>
      <PlanFocusTest />
      <PlanPlacementTest levelTestHref={links.levelTest} placementTestHref={links.placementTest} />
    </>
  );

  const summary = (className: string, suggestion?: React.ReactNode) => (
    <PlanSummary
      className={className}
      examHref={links.exam}
      logbookHref={links.logbook}
      onAdjust={() => editor.open()}
      onOpenPath={structure ? () => setPhasesOpen(true) : null}
      standing={standing}
      suggestion={suggestion}
    />
  );

  const examOver = goal.kind === "exam" && plan.status?.kind === "pastDate";
  // The bottom bar is the page's own main action; without it, a suggestion's answer is the one.
  const hasMainAction = goalStatus !== null && (goalStatus.status === "paused" || examOver);

  return (
    <PlanSuggestionProvider
      host={{
        ...end,
        courseHref: links.course,
        goalStatus,
        onAdjust: () => editor.open(),
        onEdit: editor.open,
      }}
    >
      <PageWithAside
        aside={
          <>
            {summary(IN_ASIDE_CLASS)}
            <PageHasMainAction value={hasMainAction}>
              <PlanSuggestionSlot className="hidden min-[72rem]:block" />
            </PageHasMainAction>
            <MoreSection hasChildren={structure !== null && hasTestRow} links={links}>
              {structure && focusTest}
            </MoreSection>
          </>
        }
        asideClassName="sm:max-[72rem]:grid sm:max-[72rem]:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] sm:max-[72rem]:items-start sm:max-[72rem]:gap-x-10"
        asideLabel={t("Your plan at a glance")}
        bottomBar={goalStatus && <JourneyBottomBar examOver={examOver} goalStatus={goalStatus} />}
      >
        <Page data-slot="journey">
          <PlanHeader>
            <AdjustPlanButton onAdjust={() => editor.open()} />
            <JourneyMenu courseHref={courseHref} examHref={links.exam} goal={goalMenu} />
          </PlanHeader>

          <PlanRebuildNotice />
          <PlanTestedOutChange />

          <div className="flex flex-col gap-4 empty:hidden min-[72rem]:hidden">
            {summary("", <PlanSuggestionSlot />)}
          </div>

          {!structure && <PendingRedoSection />}

          {structure ? (
            <>
              <PendingRedoSection />
              <SyllabusSection subjectHref={links.subject} syllabus={structure} />
            </>
          ) : (
            <PathSection alphabet={alphabet} courseHref={courseHref} links={links}>
              {focusTest}
            </PathSection>
          )}
        </Page>

        <PlanEditor
          onOpenChange={editor.setOpen}
          open={editor.editor.open}
          section={editor.editor.section}
        />
        {structure && !paused && (
          <PhasesSheet links={links} onOpenChange={setPhasesOpen} open={phasesOpen} />
        )}
        <GoalMenuDialogs goalTitle={goal.displayName} menu={goalMenu} />
      </PageWithAside>
    </PlanSuggestionProvider>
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
  openFullCourse = false,
  plan,
  refresh,
  shareHref,
  standing,
  syllabus = null,
  tutor,
}: {
  actions: PlanActions;
  alphabet?: JourneyAlphabet | null;
  end: PlanEnd;
  goal: PlanGoal;
  goalStatus?: GoalStatusControl | null;
  links: JourneyLinks;
  openAdjust?: boolean | PlanEditorSection;
  openFocus?: boolean;
  openFullCourse?: boolean;
  plan: PlanView;
  refresh: () => unknown;
  shareHref: string;
  standing: JourneyStanding | null;
  syllabus?: SyllabusSectionView | null;
  tutor?: PlanTutor;
}) {
  usePoll({
    active: isPhaseBeingWritten(plan),
    intervalMs: WRITING_REFRESH_MS,
    onPoll: refresh,
    startNow: false,
  });

  return (
    <PlanScreenProvider
      value={{
        actions,
        focusTestHref: links.focusTest,
        goal,
        openFocus,
        paused: goalStatus?.status === "paused",
        plan,
        shareHref,
        tutor,
      }}
    >
      <PlanSheetHosts openFullCourse={openFullCourse}>
        <JourneyBody
          alphabet={alphabet}
          end={end}
          goalStatus={goalStatus}
          links={links}
          openAdjust={openAdjust}
          standing={standing}
          syllabus={syllabus}
        />
      </PlanSheetHosts>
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
    return <ResumeGoalBar onResume={() => goalStatus.onSetStatus("active")} />;
  }

  return examOver ? <PlanExamOverBar goalStatus={goalStatus} /> : null;
}
