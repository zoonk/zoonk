"use client";

import { useState } from "react";
import { QuestionMainAction } from "../../_components/question-actions";
import { TaskActionBar } from "../../_components/task-layout";
import { VerdictBarSave, VerdictBarStreak } from "../../_components/verdict-bar";
import {
  VerdictExplain,
  VerdictExplainActions,
  VerdictExplainPanel,
} from "../../_components/verdict-explain";
import { hasDrillAnswerNotes } from "../../mistakes/drill/drill-answer-notes";
import { type LessonHref } from "../../mistakes/drill/drill-types";
import {
  type StudyAnswerFeedback,
  type StudyBlockDetail,
  type StudyQuestion,
} from "../session-types";
import { FinishReadyActions } from "./block-finish-ready";
import {
  BlockDrillNotes,
  BlockQuestionActions,
  type useBlockDrill,
  type useDraftAnswer,
} from "./block-question";
import { type QuestionBlockPhase } from "./question-block-state";
import { QuestionBlockStatus } from "./question-block-status";
import {
  type CheckedQuestion,
  QuestionExplain,
  QuestionVerdict,
  correctedMatchTotal,
  getQuestionTone,
  useQuestionExplains,
} from "./question-feedback";
import { type useQuestionBlock } from "./use-question-block";

function isQuestionPhase(phase: QuestionBlockPhase): boolean {
  return (
    phase.kind === "answering" ||
    phase.kind === "checking" ||
    phase.kind === "answerFailed" ||
    phase.kind === "feedback" ||
    phase.kind === "alreadyAnswered"
  );
}

const SHOWN_STREAK = 3;

const EXPLAIN_MAIN_ACTION_ID = "question-explain-main-action";

/** What ends the verdict's line: what the answer did to the notebook, or a streak worth showing. */
function VerdictEnd({
  checked,
  feedback,
}: {
  checked: CheckedQuestion;
  feedback: StudyAnswerFeedback;
}) {
  if (feedback.mistakeFixed) {
    return <VerdictBarSave save="fixed" />;
  }

  if (feedback.savedToNotebook) {
    return <VerdictBarSave save="saved" />;
  }

  return feedback.isCorrect &&
    !correctedMatchTotal(checked) &&
    feedback.hyperdrive.streak >= SHOWN_STREAK ? (
    <VerdictBarStreak count={feedback.hyperdrive.streak} />
  ) : null;
}

type BlockRun = ReturnType<typeof useQuestionBlock>;

/** Worked steps are for a miss: a right answer already took them. */
function getChecked({
  detail,
  phase,
  question,
}: {
  detail: StudyBlockDetail;
  phase: QuestionBlockPhase;
  question: StudyQuestion | null;
}): CheckedQuestion | null {
  if (phase.kind !== "feedback" || !question) {
    return null;
  }

  const { feedback } = phase;

  return {
    answer: phase.answer,
    feedback: { ...feedback, workedSteps: feedback.isCorrect ? [] : feedback.workedSteps },
    question,
    trueFalseLabels: detail.trueFalseLabels,
  };
}

/**
 * After a check the bar is the verdict, as in a lesson: the right answer, one reason and the row
 * that opens Explain, which holds the rest.
 */
export function BlockBar({
  ask,
  blockDrill,
  detail,
  draft,
  lessonHref,
  question,
  run,
}: {
  ask: React.ReactNode;
  blockDrill: ReturnType<typeof useBlockDrill>;
  detail: StudyBlockDetail;
  draft: ReturnType<typeof useDraftAnswer>;
  lessonHref: LessonHref | null;
  question: StudyQuestion | null;
  run: BlockRun;
}) {
  const { phase } = run.state;
  const [explaining, setExplaining] = useState<number | null>(null);
  const checked = getChecked({ detail, phase, question });
  const feedback = phase.kind === "feedback" ? phase.feedback : null;

  const notes =
    phase.kind === "feedback" &&
    hasDrillAnswerNotes({
      drill: blockDrill.drill,
      notSure: "dontKnow" in phase.answer,
      trap: phase.feedback.trap,
    });

  const explains = useQuestionExplains({ checked, notes });
  const { index } = run.state;

  return (
    <VerdictExplain
      onOpenChange={(open) => setExplaining(open ? index : null)}
      open={explains && explaining === index}
    >
      <TaskActionBar
        arrives
        band={
          checked && (
            <QuestionVerdict
              checked={checked}
              end={feedback && <VerdictEnd checked={checked} feedback={feedback} />}
              explains={explains}
            />
          )
        }
        tone={checked ? getQuestionTone(checked) : undefined}
      >
        <QuestionBlockStatus
          failures={run.state.failures}
          onRetryAnswer={run.retry}
          onRetryFinish={run.retryFinish}
          phase={phase}
        />

        <FinishReadyActions onFinish={run.retryFinish} phase={phase} />

        {question && isQuestionPhase(phase) && (
          <BlockQuestionActions
            ask={phase.kind !== "alreadyAnswered" && ask}
            blockDrill={blockDrill}
            detail={detail}
            draft={draft}
            lessonHref={lessonHref}
            question={question}
            run={run}
          />
        )}
      </TaskActionBar>

      {checked && feedback && explains && (
        <VerdictExplainPanel
          bar={
            <VerdictExplainActions ask={ask}>
              <QuestionMainAction
                action="continue"
                enter="off"
                id={EXPLAIN_MAIN_ACTION_ID}
                onPress={run.next}
              />
            </VerdictExplainActions>
          }
        >
          <QuestionExplain checked={checked}>
            <BlockDrillNotes blockDrill={blockDrill} feedback={feedback} phase={phase} />
          </QuestionExplain>
        </VerdictExplainPanel>
      )}
    </VerdictExplain>
  );
}
