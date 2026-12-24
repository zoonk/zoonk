"use client";

import { endsInGoal } from "@zoonk/core/library/activities/guide/turn-progress";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { BottomBarBand } from "@zoonk/ui/components/bottom-bar-band";
import { useExtracted } from "next-intl";
import { MainActionSlot, usePlacedSound } from "../_components/main-action-slot";
import { checksEachPair } from "../_components/match-board-state";
import {
  QuestionActions,
  QuestionDontKnow,
  QuestionMainAction,
  QuestionSecondAction,
} from "../_components/question-actions";
import { AnswersSaveError } from "../_components/save-error";
import { VerdictBarSave } from "../_components/verdict-bar";
import {
  VerdictExplain,
  VerdictExplainActions,
  VerdictExplainPanel,
} from "../_components/verdict-explain";
import {
  type CheckedQuestion,
  QuestionExplain,
  QuestionVerdict,
  getQuestionTone,
  useQuestionExplains,
} from "../session/question-block/question-feedback";
import { type SpokenDispute, type SpokenTakeRequests } from "../speech/spoken-dispute";
import { BankPracticeQuestion } from "./bank-practice-question";
import { DrillIdeas, DrillLessonLink, DrillNote, DrillStartButton } from "./drill/drill-intro";
import { type LessonHref, isIdeaFirst, offersNotSure } from "./drill/drill-types";
import {
  type MistakePracticeFeedback,
  type PracticeAnswer,
  type PracticeStep as Step,
  getPracticeAnswer,
} from "./mistake-practice-state";
import { getNotes } from "./practice-notes";
import { type useMistakePractice } from "./use-mistake-practice";

type Run = ReturnType<typeof useMistakePractice>;

/** A practice played one question at a time judges each press and has its own bar. */
export function isPlayedInTurns({ lesson }: Step): boolean {
  const guide = lesson?.step.kind === "activity" ? lesson.step.guide : undefined;
  return guide !== undefined && !endsInGoal(guide);
}

/** A board checked pair by pair sends itself with its last pair, so its action waits as Continue. */
function sendsItself({ lesson, question }: Step): boolean {
  return lesson ? checksEachPair(lesson.step) : Boolean(question?.key);
}

function getMainAction(run: Run, step: Step): React.ComponentProps<typeof QuestionMainAction> {
  const { phase } = run.state;

  if (phase.kind === "feedback") {
    return { action: "continue", onPress: run.next };
  }

  const selected = phase.kind === "answering" ? phase.selected : null;
  const answer = selected ?? (phase.kind === "answerFailed" ? phase.answer : null);

  return {
    action: sendsItself(step) ? "continue" : "check",
    busy: phase.kind === "checking" && phase.sender === "check",
    disabled: !answer,
    onPress: () => {
      if (phase.kind === "answerFailed") {
        run.retry();
        return;
      }

      if (answer) {
        run.check(answer);
      }
    },
  };
}

export type LessonPracticeRenderer = (props: {
  answer: PracticeAnswer | null;
  disabled: boolean;
  /** A wrong spoken take the learner can still say they said right, or did. */
  dispute: SpokenDispute | null;
  /** The foot of Explain's sheet on a phone: the notebook's own row of actions. */
  explainBar: React.ReactNode;
  lesson: NonNullable<Step["lesson"]>;
  /** What the notebook adds to Explain, such as a drill's trap; null when it has nothing. */
  notes: React.ReactNode;
  onAnswer: (answer: PracticeAnswer | null) => void;
  draft?: Step["entry"]["draft"];
  savePlace?: Run["savePlace"];
  onHintShown?: () => void;
  onDontKnow: () => void;
  onCheck: (answer: PracticeAnswer) => void;
  onContinue: () => void;
  onDispute: () => void;
  result: NonNullable<MistakePracticeFeedback>["lessonResult"];
  spoken: Extract<Run["state"]["phase"], { kind: "feedback" }>["spoken"];
  onRecord: Run["record"];
  recordIssue: Run["recordIssue"];
  /** Says the answer didn't go through, for a screen that draws its own bar. */
  saveError?: React.ReactNode;
  spokenTakes: SpokenTakeRequests | undefined;
  /** What ends the verdict's line when the notebook has a mark for it, such as "Fixed". */
  verdictEnd: React.ReactNode;
}) => React.ReactNode;

export function PracticeStepActions({
  ask,
  lessonHref,
  run,
  step,
}: {
  ask?: React.ReactNode;
  lessonHref: LessonHref | null;
  run: Run;
  step: Step;
}) {
  const t = useExtracted();
  const { phase } = run.state;

  const answering =
    phase.kind !== "feedback" &&
    !run.practiceRetry &&
    offersNotSure({ drill: step.entry.drill, question: step.question, step: step.lesson?.step });

  const canRetry =
    phase.kind === "feedback" &&
    phase.feedback.answerId &&
    step.lesson?.step.kind === "activity" &&
    step.lesson.step.content.practice;

  const sender = phase.kind === "checking" ? phase.sender : null;
  const checking = sender !== null;
  const sound = usePlacedSound();

  if (phase.kind === "idea") {
    return (
      <QuestionActions
        ask={ask}
        secondary={<DrillLessonLink drill={step.entry.drill} lessonHref={lessonHref} />}
      >
        <DrillStartButton onStart={run.start} />
      </QuestionActions>
    );
  }

  return (
    <QuestionActions
      ask={ask}
      secondary={
        canRetry ? (
          <QuestionSecondAction onClick={() => run.select(null)}>
            {t("Try again")}
          </QuestionSecondAction>
        ) : (
          answering && (
            <QuestionDontKnow busy={sender === "notSure"} disabled={checking} onPress={run.notSure}>
              {step.entry.drill.kind === "noGuessing" && t("I’m not sure")}
            </QuestionDontKnow>
          )
        )
      }
      stackSecondary={Boolean(canRetry)}
    >
      {sound}

      <MainActionSlot>
        <QuestionMainAction {...getMainAction(run, step)} />
      </MainActionSlot>
    </QuestionActions>
  );
}

type Graded = Extract<Run["state"]["phase"], { kind: "feedback" }>;

const EXPLAIN_MAIN_ACTION_ID = "practice-explain-main-action";

function getVerdictEnd({ feedback }: Graded): React.ReactNode {
  if (feedback.lessonResult?.isCorrect !== false && feedback.fixedMistakeIds.length > 0) {
    return <VerdictBarSave save="fixed" />;
  }

  if (feedback.requiresLaterDay) {
    return <VerdictBarSave save="later" />;
  }

  return feedback.lessonResult?.savedMistake ? <VerdictBarSave save="saved" /> : null;
}

function ExplainBar({ ask, run }: { ask: React.ReactNode; run: Run }) {
  return (
    <VerdictExplainActions ask={ask}>
      <QuestionMainAction
        action="continue"
        enter="off"
        id={EXPLAIN_MAIN_ACTION_ID}
        onPress={run.next}
      />
    </VerdictExplainActions>
  );
}

/**
 * A bank question's verdict, placed in the run's bar as a lesson step's is: the right answer, one
 * reason and the row that opens Explain.
 */
function PracticeFeedback({
  checked,
  end,
  explainBar,
  notes,
}: {
  checked: CheckedQuestion;
  end: React.ReactNode;
  explainBar: React.ReactNode;
  notes: React.ReactNode;
}) {
  const explains = useQuestionExplains({ checked, notes: notes !== null });

  return (
    <VerdictExplain>
      <BottomBarBand arrives tone={getQuestionTone(checked)}>
        <QuestionVerdict checked={checked} end={end} explains={explains} />
      </BottomBarBand>

      {explains && (
        <VerdictExplainPanel bar={explainBar}>
          <QuestionExplain checked={checked}>{notes}</QuestionExplain>
        </VerdictExplainPanel>
      )}
    </VerdictExplain>
  );
}

function ReplayQuestion({
  ask,
  run,
  step,
  renderLesson,
}: {
  ask: React.ReactNode;
  run: Run;
  step: Step;
  renderLesson: LessonPracticeRenderer;
}) {
  if (!step.lesson) {
    return null;
  }

  const { phase } = run.state;
  const graded = phase.kind === "feedback" ? phase : null;

  return renderLesson({
    answer: getPracticeAnswer(run.state),
    disabled: phase.kind === "checking",
    dispute: graded?.dispute ?? null,
    draft: run.practiceRetry ? undefined : step.entry.draft,
    explainBar: <ExplainBar ask={ask} run={run} />,
    lesson: step.lesson,
    notes: graded && getNotes({ drill: step.entry.drill, graded }),
    onAnswer: run.select,
    onCheck: run.check,
    onContinue: run.next,
    onDispute: run.dispute,
    onDontKnow: run.notSure,
    onHintShown: run.hintShown,
    onRecord: run.record,
    recordIssue: run.recordIssue,
    result: graded?.feedback.lessonResult ?? null,
    saveError: phase.kind === "answerFailed" && (
      <AnswersSaveError failures={run.state.failures} onRetry={run.retry} />
    ),
    savePlace: run.practiceRetry ? undefined : run.savePlace,
    spoken: graded?.spoken,
    spokenTakes: run.spokenTakes,
    verdictEnd: graded && getVerdictEnd(graded),
  });
}

export function PracticeStepView({
  ask,
  lessonHref,
  run,
  step,
  trueFalseLabels,
  renderLesson,
}: {
  ask: React.ReactNode;
  lessonHref: LessonHref | null;
  run: Run;
  step: Step;
  trueFalseLabels: TrueFalseLabels;
  renderLesson: LessonPracticeRenderer;
}) {
  const { phase } = run.state;
  const { drill } = step.entry;
  const { question } = step;

  if (phase.kind === "idea") {
    return <DrillIdeas count={step.entry.questions.length} drill={drill} />;
  }

  const graded = phase.kind === "feedback" ? phase : null;

  return (
    <>
      {step.firstOfEntry && !isIdeaFirst(drill) && !isPlayedInTurns(step) && (
        <DrillNote drill={drill} lessonHref={lessonHref} />
      )}

      <ReplayQuestion
        key={
          step.lesson?.step.kind === "activity" && step.lesson.step.content.practice && graded
            ? "result"
            : "task"
        }
        ask={ask}
        run={run}
        step={step}
        renderLesson={renderLesson}
      />

      {question && (
        <BankPracticeQuestion question={question} run={run} trueFalseLabels={trueFalseLabels} />
      )}

      {graded && question && (
        <PracticeFeedback
          checked={{ answer: graded.answer, feedback: graded.feedback, question, trueFalseLabels }}
          end={getVerdictEnd(graded)}
          explainBar={<ExplainBar ask={ask} run={run} />}
          notes={getNotes({ drill, graded })}
        />
      )}
    </>
  );
}
