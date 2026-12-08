"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { AnswerFeelContext, useQuestionRunFeel } from "../_components/answer-feel";
import { useCheckNote } from "../_components/check-note";
import { MainActionSlotProvider, usePlacedMainActionNote } from "../_components/main-action-slot";
import { QuestionActions } from "../_components/question-actions";
import { AnswersSaveError } from "../_components/save-error";
import { TaskClose } from "../_components/task-close";
import {
  TaskActionBar,
  TaskAside,
  TaskBody,
  getTaskAsideRootProps,
} from "../_components/task-layout";
import { useScreenAtTop } from "../_utils/use-screen-at-top";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { ContentFeedbackMenu } from "../feedback/content-feedback-menu";
import { usePreloadBaseMaps } from "../maps/base-map-store";
import { type QuestionTutor } from "../questions/question-tutor";
import { usePreloadMath } from "../rich-text/use-preload-math";
import { FailedMoment } from "../session/failed-moment";
import { QuestionBlockHeader } from "../session/question-block/question-block-header";
import { TaskStudyBlockSkipItem, TaskStudyBlockSkipMenu } from "../session/study-block-skip-menu";
import { useSpokenDisputeNote } from "../speech/spoken-dispute";
import { type LessonHref } from "./drill/drill-types";
import {
  type PracticeEntry,
  canPracticeAgain,
  getPracticeScore,
  getPracticeSegments,
} from "./mistake-practice-state";
import { NothingToPractice, PracticeDone, PracticeSaving } from "./practice-done";
import {
  type LessonPracticeRenderer,
  PracticeStepActions,
  PracticeStepView,
} from "./practice-step";
import { getPracticeTutorItem } from "./practice-tutor-item";
import { type MistakePracticeActions, useMistakePractice } from "./use-mistake-practice";

export type { LessonPracticeRenderer } from "./practice-step";
export type {
  MistakePracticeFeedback,
  MistakePracticeSummary,
  PracticeEntry,
} from "./mistake-practice-state";

type Run = ReturnType<typeof useMistakePractice>;

/** The run asks nothing more: its finish is out, failed or done. */
function isOver(kind: Run["state"]["phase"]["kind"]): boolean {
  return kind === "ending" || kind === "finishFailed" || kind === "ended";
}

/** The run asked something and its finish is in, or it has nothing left to ask. */
function hasFinished(run: Run): boolean {
  const { kind } = run.state.phase;

  if (run.steps.length === 0 || kind === "ending" || kind === "finishFailed") {
    return false;
  }

  return kind === "ended" || !run.step;
}

function EndButton({ backHref, run }: { backHref: string; run: Run }) {
  const t = useExtracted();
  const { phase } = run.state;

  if (run.state.answerIds.length === 0 || isOver(phase.kind)) {
    return <TaskClose href={backHref} />;
  }

  return (
    <TaskClose
      disabled={phase.kind === "checking"}
      label={t("Leave. What you answered counts.")}
      onPress={run.end}
    />
  );
}

function QuestionMenu({ run }: { run: Run }) {
  const t = useExtracted();
  const { phase } = run.state;

  const label = t("Question options");

  if (!run.step || isOver(phase.kind)) {
    return null;
  }

  if (phase.kind === "idea") {
    return <TaskStudyBlockSkipMenu label={label} />;
  }

  return (
    <ContentFeedbackMenu
      label={label}
      screen="mistake-practice"
      target={
        run.step.lesson
          ? { contentId: run.step.lesson.step.id, contentKind: "step" }
          : { contentId: run.step.question?.itemId ?? "", contentKind: "item" }
      }
    >
      <TaskStudyBlockSkipItem />
    </ContentFeedbackMenu>
  );
}

/**
 * A failed save says so on the bar itself, with its Try again, so the note over the bar stays quiet.
 * After a check the bar is the verdict, which the step in view places in its band.
 */
function PracticeBar({
  askButton,
  lessonHref,
  run,
  step,
}: {
  askButton: React.ReactNode;
  lessonHref: LessonHref | null;
  run: Run;
  step: NonNullable<Run["step"]>;
}) {
  const { phase } = run.state;
  const checkNote = useCheckNote({ checking: phase.kind === "checking" });
  const placedNote = usePlacedMainActionNote();
  const disputeNote = useSpokenDisputeNote(phase.kind === "feedback" ? phase.dispute : null);

  return (
    <TaskActionBar
      note={phase.kind === "answerFailed" ? null : (checkNote ?? disputeNote ?? placedNote)}
    >
      {phase.kind === "answerFailed" && (
        <AnswersSaveError failures={run.state.failures} onRetry={run.retry} />
      )}
      <QuestionActions ask={askButton}>
        <PracticeStepActions lessonHref={lessonHref} run={run} step={step} />
      </QuestionActions>
    </TaskActionBar>
  );
}

/** A check's sound and a pick's, once each as it lands; "I'm not sure" and a read screen are quiet. */
function usePracticeFeel(run: Run) {
  const { phase, verdicts } = run.state;
  const check = phase.kind === "feedback" ? phase : null;
  const verdict = check ? verdicts.at(-1) : undefined;

  return useQuestionRunFeel({
    check,
    isCorrect: verdict === "right" || verdict === "wrong" ? verdict === "right" : null,
  });
}

/** A question's own phases (answering, checking, feedback) are one screen. */
function getScreen(kind: Run["state"]["phase"]["kind"]) {
  return kind === "idea" || isOver(kind) ? kind : "question";
}

function PracticeBody({
  askButton,
  doneHref,
  dayBlock,
  lessonHref,
  renderLesson,
  run,
  trueFalseLabels,
}: {
  askButton: React.ReactNode;
  doneHref: string;
  dayBlock: boolean;
  lessonHref: LessonHref | null;
  renderLesson: LessonPracticeRenderer;
  run: Run;
  trueFalseLabels: TrueFalseLabels;
}) {
  const t = useExtracted();
  const { phase } = run.state;
  useScreenAtTop(`${run.state.index}:${getScreen(phase.kind)}`);

  // An emptied block has no answers to keep: only marking it done didn't go through.
  if (phase.kind === "finishFailed") {
    const answered = run.state.answerIds.length > 0;

    return (
      <FailedMoment
        failures={run.state.failures}
        message={
          answered
            ? undefined
            : t({
                description:
                  "Under \"Already fixed\" when marking the day's practice done didn't reach the server.",
                message: "We couldn't mark it done. Check your connection.",
              })
        }
        onRetry={run.end}
        title={
          answered
            ? t({
                description:
                  "Title of a practice of mistakes whose end didn't reach the server, so it doesn't count yet.",
                message: "Your practice isn't saved yet",
              })
            : t({
                description:
                  "Title when a day's practice of mistakes opens and every one of its mistakes was already fixed elsewhere.",
                message: "Already fixed",
              })
        }
      />
    );
  }

  if (phase.kind === "ending") {
    return <PracticeSaving />;
  }

  if (run.steps.length === 0) {
    return <NothingToPractice dayBlock={dayBlock} doneHref={doneHref} />;
  }

  if (!run.step) {
    return null;
  }

  return (
    <MainActionSlotProvider>
      <BottomBarBandSlot>
        {/* A lesson's step keeps the lesson's room above the actions, so its word bank sits where it does there. */}
        <TaskBody className={cn(run.step.lesson && "pb-6")}>
          {/* Each step starts fresh: two entries can replay one item with different numbers. */}
          <PracticeStepView
            ask={askButton}
            key={run.state.index}
            lessonHref={lessonHref}
            renderLesson={renderLesson}
            run={run}
            step={run.step}
            trueFalseLabels={trueFalseLabels}
          />
        </TaskBody>

        <PracticeBar askButton={askButton} lessonHref={lessonHref} run={run} step={run.step} />
      </BottomBarBandSlot>
    </MainActionSlotProvider>
  );
}

/**
 * A day's block run (`dayBlock`) waits for its completion before it's over and offers no Practice
 * again: it goes on to the day's next stop.
 */
export function MistakePracticeRun({
  actions,
  backHref,
  buddy,
  dayBlock = false,
  doneHref,
  lessonHref,
  practice,
  renderLesson,
  trueFalseLabels,
  tutor = null,
}: {
  actions: MistakePracticeActions;
  backHref: string;
  buddy?: LearnBuddy | null;
  dayBlock?: boolean;
  /** Where the done screen's main action goes; a day's block goes on to the day's next stop. */
  doneHref?: string;
  lessonHref: LessonHref | null;
  practice: PracticeEntry[];
  renderLesson: LessonPracticeRenderer;
  trueFalseLabels: TrueFalseLabels;
  tutor?: QuestionTutor | null;
}) {
  usePreloadBaseMaps(practice);
  const t = useExtracted();
  const run = useMistakePractice({ actions, dayBlock, practice });
  const feel = usePracticeFeel(run);
  const { phase } = run.state;
  usePreloadMath(run.state.steps);

  const asking = !isOver(phase.kind) && run.step !== null;
  const asideRoot = tutor && asking ? getTaskAsideRootProps() : null;

  const done = hasFinished(run);

  const content = done ? (
    <PracticeDone
      again={!dayBlock && canPracticeAgain(run.state) ? run.again : null}
      backHref={backHref}
      buddy={buddy}
      dayBlock={dayBlock}
      doneHref={doneHref ?? backHref}
      score={getPracticeScore(run.state)}
      summary={phase.kind === "ended" ? phase.summary : null}
    />
  ) : (
    <div
      className={cn("flex flex-1 flex-col", asideRoot?.className)}
      data-aside={asideRoot?.["data-aside"]}
    >
      <QuestionBlockHeader
        close={<EndButton backHref={backHref} run={run} />}
        index={run.state.index}
        menu={<QuestionMenu run={run} />}
        segments={getPracticeSegments(run.state)}
        title={t("Practice mistakes")}
        total={isOver(phase.kind) ? 0 : run.steps.length}
      />

      <AnswerFeelContext value={feel}>
        <PracticeBody
          askButton={tutor?.button}
          doneHref={doneHref ?? backHref}
          dayBlock={dayBlock}
          lessonHref={lessonHref}
          renderLesson={renderLesson}
          run={run}
          trueFalseLabels={trueFalseLabels}
        />
      </AnswerFeelContext>

      {tutor && asking && (
        <TaskAside label={t("Help with this question")} meta={tutor.asideMeta(null)}>
          {tutor.aside}
        </TaskAside>
      )}
    </div>
  );

  return tutor ? tutor.wrap(getPracticeTutorItem(run), content) : content;
}
