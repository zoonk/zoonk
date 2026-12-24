"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { AnswerFeelContext, useQuestionRunFeel } from "../_components/answer-feel";
import { useCheckNote } from "../_components/check-note";
import { MainActionSlotProvider, usePlacedMainActionNote } from "../_components/main-action-slot";
import { QuestionOptionProvider, usePlacedQuestionOption } from "../_components/question-option";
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
import { focusQuestion } from "../questions/focus-question";
import { type QuestionTutor } from "../questions/question-tutor";
import { usePreloadMath } from "../rich-text/use-preload-math";
import { FailedMoment } from "../session/failed-moment";
import { QuestionBlockHeader } from "../session/question-block/question-block-header";
import { TaskStudyBlockSkipItem, TaskStudyBlockSkipMenu } from "../session/study-block-skip-menu";
import { useSpokenDisputeNote } from "../speech/spoken-dispute";
import { type LessonHref } from "./drill/drill-types";
import {
  type PracticeBatch,
  canPracticeAgain,
  getPracticeScore,
  getPracticeSegments,
} from "./mistake-practice-state";
import { NothingToPractice, PracticeDone, PracticeSaving } from "./practice-done";
import {
  type LessonPracticeRenderer,
  PracticeStepActions,
  PracticeStepView,
  isPlayedInTurns,
} from "./practice-step";
import { getPracticeTutorItem } from "./practice-tutor-item";
import { type MistakePracticeActions, useMistakePractice } from "./use-mistake-practice";

export type { LessonPracticeRenderer } from "./practice-step";
export type {
  MistakePracticeFeedback,
  MistakePracticeSummary,
  PracticeBatch,
} from "./mistake-practice-state";

type Run = ReturnType<typeof useMistakePractice>;

/** The run asks nothing more: its finish is out, failed or done. */
function isOver(kind: Run["state"]["phase"]["kind"]): boolean {
  return kind === "ending" || kind === "finishFailed" || kind === "ended";
}

function PracticeClose({ backHref, run }: { backHref: string; run: Run }) {
  const t = useExtracted();
  const hint = run.state.verdicts.length > 0 ? t("What you answered counts.") : undefined;
  return <TaskClose hint={hint} href={backHref} />;
}

function QuestionMenu({ run }: { run: Run }) {
  const t = useExtracted();
  const { phase } = run.state;

  const label = t("Question options");
  const option = usePlacedQuestionOption();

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
      {option}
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
      <PracticeStepActions ask={askButton} lessonHref={lessonHref} run={run} step={step} />
    </TaskActionBar>
  );
}

/** A check's sound and a pick's, once each as it lands; "I'm not sure" and a read screen are quiet. */
function usePracticeFeel(run: Run) {
  const { phase, verdicts } = run.state;
  const check = phase.kind === "feedback" ? phase : null;
  const verdict = check ? verdicts.at(-1) : undefined;

  const result =
    check && "kind" in check.answer && check.answer.kind === "activity"
      ? check.feedback.lessonResult
      : null;

  const scored = verdict === "right" || verdict === "wrong" ? verdict === "right" : null;

  return useQuestionRunFeel({ check, isCorrect: result?.checked ? result.isCorrect : scored });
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
  const screen = `${run.state.index}:${getScreen(phase.kind)}`;
  useScreenAtTop(screen);

  // An emptied block has no answers to keep: only marking it done didn't go through.
  if (phase.kind === "finishFailed") {
    const answered = run.state.verdicts.length > 0;

    return (
      <FailedMoment
        failures={run.state.failures}
        message={
          answered
            ? undefined
            : t({
                description:
                  "Under \"Already fixed\" when marking the day's practice done didn't reach the server.",
                message: "We couldn’t mark it done. Check your connection.",
              })
        }
        onReconnect={run.end}
        onRetry={run.end}
        title={
          answered
            ? t({
                description:
                  "Title of a practice of mistakes whose end didn't reach the server, so it doesn't count yet.",
                message: "Your practice isn’t saved yet",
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

  const view = (
    <PracticeStepView
      ask={askButton}
      lessonHref={lessonHref}
      renderLesson={renderLesson}
      run={run}
      step={run.step}
      trueFalseLabels={trueFalseLabels}
    />
  );

  if (isPlayedInTurns(run.step) && phase.kind !== "idea") {
    return (
      <div className="flex flex-1 flex-col" key={screen} ref={focusQuestion}>
        {view}
      </div>
    );
  }

  return (
    <MainActionSlotProvider>
      <BottomBarBandSlot>
        {/* A lesson's step keeps the lesson's room above the actions, so its word bank sits where it does there. */}
        <TaskBody className={cn(run.step.lesson && "pb-6")} key={screen} ref={focusQuestion}>
          {view}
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
  progress,
  roundId,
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
  renderLesson: LessonPracticeRenderer;
  trueFalseLabels: TrueFalseLabels;
  tutor?: QuestionTutor | null;
} & PracticeBatch) {
  const t = useExtracted();
  const run = useMistakePractice({ actions, batch: { practice, progress, roundId }, dayBlock });
  usePreloadBaseMaps(run.state.steps);
  const feel = usePracticeFeel(run);
  const { phase } = run.state;
  usePreloadMath(run.state.steps);

  const asking = getPracticeTutorItem(run);
  const asideRoot = tutor && asking ? getTaskAsideRootProps() : null;

  const content =
    phase.kind === "ended" && run.steps.length > 0 ? (
      <PracticeDone
        again={!dayBlock && canPracticeAgain(run.state) ? run.again : null}
        backHref={backHref}
        buddy={buddy}
        dayBlock={dayBlock}
        doneHref={doneHref ?? backHref}
        score={getPracticeScore(run.state)}
        summary={phase.summary}
      />
    ) : (
      <div
        className={cn("flex flex-1 flex-col", asideRoot?.className)}
        data-aside={asideRoot?.["data-aside"]}
        data-slot="mistake-practice"
      >
        <QuestionBlockHeader
          close={<PracticeClose backHref={backHref} run={run} />}
          index={run.state.index}
          menu={<QuestionMenu run={run} />}
          segments={getPracticeSegments(run.state)}
          title={t("Practice mistakes")}
          total={isOver(phase.kind) ? 0 : run.steps.length}
        />

        <AnswerFeelContext value={feel}>
          <PracticeBody
            askButton={asking && tutor?.button}
            doneHref={doneHref ?? backHref}
            dayBlock={dayBlock}
            key={`${run.state.roundId}:${run.step?.entry.mistakeId}`}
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

  const runContent = <QuestionOptionProvider>{content}</QuestionOptionProvider>;
  return tutor ? tutor.wrap(asking, runContent) : runContent;
}
