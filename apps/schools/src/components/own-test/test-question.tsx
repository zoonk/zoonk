"use client";

import { type ShownTestQuestion, type TestAnswer } from "@zoonk/core/schools/tests/own-questions";
import { ItemStem, ItemSupport } from "@zoonk/learn/questions/item-text";
import { NumericAnswerField } from "@zoonk/learn/questions/numeric-answer-field";
import { useTrueFalseLabels } from "@zoonk/learn/questions/use-true-false-labels";
import { ChoiceRows } from "@zoonk/learn/session/question-block/choice-question";
import { HeardQuestion } from "@zoonk/player/lesson/heard/heard-question";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const MAX_TEXT = 20_000;

/** Null is a box they cleared. */
export type SayAnswer = (said: { answer: TestAnswer | null; isTyped: boolean }) => void;

function AnswerField({
  answer,
  onNext,
  onSay,
  question: { entry, format, options, unit },
}: {
  answer: TestAnswer | undefined;
  onNext: () => void;
  onSay: SayAnswer;
  question: ShownTestQuestion;
}) {
  const t = useExtracted();
  const { answerLabel } = useTrueFalseLabels("trueFalse");
  const choices = format === "trueFalse" ? [answerLabel(true), answerLabel(false)] : options;

  if (choices) {
    return (
      <ChoiceRows
        disabled={false}
        onPick={(selectedIndex) => onSay({ answer: { selectedIndex }, isTyped: false })}
        options={choices}
        picked={answer && "selectedIndex" in answer ? [answer.selectedIndex] : []}
      />
    );
  }

  return format === "numeric" ? (
    <NumericAnswerField
      entry={entry}
      locked={false}
      onChange={(number) => onSay({ answer: number === null ? null : { number }, isTyped: true })}
      onSubmit={(number) => {
        onSay({ answer: { number }, isTyped: true });
        onNext();
      }}
      result={null}
      unit={unit}
      value={answer && "number" in answer ? answer.number : null}
    />
  ) : (
    <Textarea
      aria-label={t("Your answer")}
      className="min-h-40 text-base"
      defaultValue={answer && "text" in answer ? answer.text : ""}
      maxLength={MAX_TEXT}
      onChange={({ target: { value: text } }) =>
        onSay({ answer: text.trim() ? { text } : null, isTyped: true })
      }
    />
  );
}

/** One question of a test. It takes an answer and says nothing of whether it's right. */
export function TestQuestion({
  answer,
  isLarge,
  onNext,
  onSay,
  question,
}: {
  answer: TestAnswer | undefined;
  isLarge: boolean;
  onNext: () => void;
  onSay: SayAnswer;
  question: ShownTestQuestion;
}) {
  const { context, heard, image, options, question: stem, questionId, visual } = question;

  if (heard && options) {
    return (
      <HeardQuestion
        onPick={(selectedIndex) => onSay({ answer: { selectedIndex }, isTyped: false })}
        picked={answer && "selectedIndex" in answer ? answer.selectedIndex : null}
        question={{ heard, image, options, question: stem, questionId }}
      />
    );
  }

  return (
    <div className={cn("flex flex-col gap-6", isLarge && "zoom-[1.3]")} dir="auto">
      <div className="flex flex-col gap-4">
        <ItemSupport context={context} image={image} visual={visual} />
        <div className="text-xl leading-snug font-semibold tracking-tight text-pretty sm:text-2xl">
          <ItemStem heading="h1" text={stem} />
        </div>
      </div>
      <AnswerField answer={answer} onNext={onNext} onSay={onSay} question={question} />
    </div>
  );
}
