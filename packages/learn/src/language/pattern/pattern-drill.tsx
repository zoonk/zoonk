"use client";

import { BottomBarBand } from "@zoonk/ui/components/bottom-bar-band";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { MomentReadouts } from "../../_components/moment-readouts";
import { QuestionTitle } from "../../_components/question-title";
import {
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarVerdict,
} from "../../_components/verdict-bar";
import { focusQuestion } from "../../questions/focus-question";
import { ItemLine } from "../../questions/item-text";
import { MomentHeader } from "../../session/moment-header";
import { ChoiceQuestion } from "../../session/question-block/choice-question";
import { type DrillFeedback, type DrillQuestion, toDrillFeedback } from "./pattern-drill-feedback";
import { type PatternPracticeResult } from "./use-pattern-drill";

/**
 * The check's verdict, placed in the host's bar as a lesson's is: the right option on a miss, then
 * the explanation whole, since a drill has no Explain to hold the rest.
 */
function DrillGrade({ feedback, right }: { feedback: DrillFeedback; right: string }) {
  const t = useExtracted();
  const tone = feedback.isCorrect ? "right" : "wrong";

  return (
    <BottomBarBand arrives tone={tone}>
      <VerdictBar aria-label={t("Answer feedback")} tone={tone}>
        <VerdictBarHeader>
          <VerdictBarVerdict verdict={feedback.isCorrect ? "correct" : "incorrect"} />
        </VerdictBarHeader>

        {!feedback.isCorrect && right && (
          <VerdictBarAnswer>
            <ItemLine text={right} />
          </VerdictBarAnswer>
        )}

        {feedback.explanation && (
          <VerdictBarReason className="line-clamp-none">
            <ItemLine text={feedback.explanation} />
          </VerdictBarReason>
        )}
      </VerdictBar>
    </BottomBarBand>
  );
}

/** `translation` is the sentence in the learner's language, read under it. */
export function PatternDrillQuestion({
  answer,
  onPick,
  question,
}: {
  answer: string | null;
  onPick: (option: string | null) => void;
  question: DrillQuestion;
}) {
  const translationId = useId();
  const feedback = toDrillFeedback({ answer, question });
  const right = feedback?.correctAnswer.selectedIndex ?? -1;

  return (
    <div className="flex flex-col gap-4" ref={focusQuestion}>
      <div className="flex flex-col gap-1">
        <QuestionTitle tabIndex={-1} text={question.sentence} />
        {question.translation && (
          <p className="text-muted-foreground" id={translationId}>
            {question.translation}
          </p>
        )}
      </div>

      <ChoiceQuestion
        describedBy={question.translation ? translationId : undefined}
        disabled={false}
        onChange={(choice) =>
          onPick(
            choice && "selectedIndex" in choice
              ? (question.options[choice.selectedIndex] ?? null)
              : null,
          )
        }
        options={question.options}
        result={
          feedback && answer !== null
            ? { correct: [right], picked: [question.options.indexOf(answer)] }
            : null
        }
        select={1}
      />

      {feedback && <DrillGrade feedback={feedback} right={question.options[right] ?? ""} />}
    </div>
  );
}

export function PatternDrillResult({ result }: { result: PatternPracticeResult }) {
  const t = useExtracted();
  const allRight = result.correct === result.total;

  return (
    <MomentHeader
      detail={allRight ? t("You've got this rule.") : undefined}
      title={t("Practice done")}
    >
      <MomentReadouts
        brainPower={result.brainPower}
        score={{ answered: result.total, correct: result.correct }}
      />
    </MomentHeader>
  );
}
