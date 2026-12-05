"use client";

import { useExtracted } from "next-intl";
import { MomentReadouts } from "../../_components/moment-readouts";
import { ChoiceQuestion, type ChoiceQuestionView } from "../../questions/choice-question";
import { MomentHeader } from "../../session/moment-header";
import { type DrillQuestion, toDrillFeedback } from "./pattern-drill-feedback";
import { type PatternPracticeResult } from "./use-pattern-drill";

/**
 * Not a bank item: the question reads only its format, options and text, so the ids just name the
 * sentence.
 */
function toChoiceQuestion({
  index,
  question,
}: {
  index: number;
  question: DrillQuestion;
}): ChoiceQuestionView {
  return {
    context: null,
    format: "multipleChoice",
    image: null,
    itemId: `pattern-drill-${index}`,
    options: question.options,
    question: question.sentence,
    select: 1,
    skillId: "",
    visual: null,
  };
}

export function PatternDrillQuestion({
  answer,
  index,
  onPick,
  picked,
  question,
}: {
  answer: string | null;
  index: number;
  onPick: (option: string) => void;
  picked: string | null;
  question: DrillQuestion;
}) {
  const selectedIndex = picked === null ? -1 : question.options.indexOf(picked);

  return (
    <ChoiceQuestion
      feedback={toDrillFeedback({ answer, question })}
      onSelect={(choice) => {
        const option =
          choice && "selectedIndex" in choice ? question.options[choice.selectedIndex] : null;

        if (option !== undefined && option !== null) {
          onPick(option);
        }
      }}
      question={toChoiceQuestion({ index, question })}
      selected={selectedIndex === -1 ? null : { selectedIndex }}
      translation={question.translation}
    />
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
