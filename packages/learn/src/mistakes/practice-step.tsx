"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { BottomBarBand } from "@zoonk/ui/components/bottom-bar-band";
import { useExtracted } from "next-intl";
import { LessonSummaryIdeas } from "../_components/lesson-summary-ideas";
import { MainActionSlot, usePlacedSound } from "../_components/main-action-slot";
import { checksEachPair } from "../_components/match-board-state";
import {
  QuestionActions,
  QuestionDontKnow,
  QuestionMainAction,
} from "../_components/question-actions";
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
import { DrillAnswerNotes, hasDrillAnswerNotes } from "./drill/drill-answer-notes";
import { DrillIdeas, DrillLessonLink, DrillNote, DrillStartButton } from "./drill/drill-intro";
import { type Drill, type LessonHref, isIdeaFirst } from "./drill/drill-types";
import {
  type MistakePracticeFeedback,
  type PracticeAnswer,
  type PracticeStep as Step,
  getPracticeAnswer,
} from "./mistake-practice-state";
import { type useMistakePractice } from "./use-mistake-practice";

type Run = ReturnType<typeof useMistakePractice>;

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
  onDontKnow: () => void;
  onCheck: (answer: PracticeAnswer) => void;
  onContinue: () => void;
  onDispute: () => void;
  result: NonNullable<MistakePracticeFeedback>["lessonResult"];
  spoken: Extract<Run["state"]["phase"], { kind: "feedback" }>["spoken"];
  onRecord: Run["record"];
  recordIssue: Run["recordIssue"];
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
  const answering = phase.kind !== "feedback";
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
        answering && (
          <QuestionDontKnow busy={sender === "notSure"} disabled={checking} onPress={run.notSure}>
            {step.entry.drill.kind === "noGuessing" && t("I'm not sure")}
          </QuestionDontKnow>
        )
      }
    >
      {sound}

      {(step.lesson?.step.kind !== "challenge" || phase.kind === "feedback") && (
        <MainActionSlot>
          <QuestionMainAction {...getMainAction(run, step)} />
        </MainActionSlot>
      )}
    </QuestionActions>
  );
}

type Graded = Extract<Run["state"]["phase"], { kind: "feedback" }>;

const EXPLAIN_MAIN_ACTION_ID = "practice-explain-main-action";

/** A fixed entry leaves the notebook, which the verdict's line says with its mark. */
function getVerdictEnd({ feedback }: Graded): React.ReactNode {
  return feedback.fixedMistakeIds.length > 0 ? <VerdictBarSave save="fixed" /> : null;
}

function hasNotebookNote({ feedback }: Graded): boolean {
  return feedback.fixedMistakeIds.length > 1 || feedback.requiresLaterDay;
}

/** What the mark can't say: how many entries one answer fixed, or why a right answer fixed none yet. */
function NotebookNote({ feedback }: { feedback: NonNullable<MistakePracticeFeedback> }) {
  const t = useExtracted();
  const count = feedback.fixedMistakeIds.length;

  if (count > 1) {
    return (
      <p className="text-muted-foreground text-sm">
        {t({
          description: '"Your notebook" is the learner\'s Mistakes notebook.',
          message:
            "{count, plural, =0 {No mistakes fixed} one {Mistake fixed. It leaves your notebook.} other {# mistakes fixed. They leave your notebook.}}",
          values: { count },
        })}
      </p>
    );
  }

  if (feedback.requiresLaterDay) {
    return (
      <p className="text-muted-foreground text-sm">
        {t({
          description:
            "After a right answer to a question the learner missed earlier the same day. A mistake is fixed only by a right answer on a later day.",
          message: "This question comes back another day to make sure.",
        })}
      </p>
    );
  }

  return null;
}

/** What the notebook adds to Explain; null when it has nothing, so Explain isn't offered for it. */
function getNotes({ drill, graded }: { drill: Drill; graded: Graded }): React.ReactNode {
  const answer = { drill, notSure: "dontKnow" in graded.answer, trap: graded.feedback.trap };

  const lesson = isIdeaFirst(drill) ? drill.lesson : null;

  if (!lesson && !hasDrillAnswerNotes(answer) && !hasNotebookNote(graded)) {
    return null;
  }

  return (
    <>
      <DrillAnswerNotes {...answer} />
      <NotebookNote feedback={graded.feedback} />
      {lesson && (
        <section>
          <h3 className="text-sm font-medium">{lesson.title}</h3>
          <LessonSummaryIdeas ideas={lesson.ideas} />
        </section>
      )}
    </>
  );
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
    explainBar: <ExplainBar ask={ask} run={run} />,
    lesson: step.lesson,
    notes: graded && getNotes({ drill: step.entry.drill, graded }),
    onAnswer: run.select,
    onCheck: run.check,
    onContinue: run.next,
    onDispute: run.dispute,
    onDontKnow: run.notSure,
    onRecord: run.record,
    recordIssue: run.recordIssue,
    result: graded?.feedback.lessonResult ?? null,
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
      {step.firstOfEntry && !isIdeaFirst(drill) && (
        <DrillNote answered={graded !== null} drill={drill} lessonHref={lessonHref} />
      )}

      <ReplayQuestion ask={ask} run={run} step={step} renderLesson={renderLesson} />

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
