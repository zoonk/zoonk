"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { VerdictBarAnswer } from "@zoonk/learn/_components/verdict-bar";
import { RomanizationText } from "../../components/romanization-text";
import { isLanguageStep } from "../_utils/lesson-steps";
import { type BarAnswer, BarAnswerText } from "./lesson-correction";
import { type ShownVerdict } from "./lesson-verdict";

/** How the right answer sounds, for a learner who can't read its script yet. */
function getAnswerRomanization({ result, step }: ShownVerdict): string | null {
  const { correctAnswer } = result;

  if (!correctAnswer || !isLanguageStep(step) || step.kind === "listening") {
    return null;
  }

  const { content, sentence, word } = step.exercise;

  if (step.kind === "multipleChoice") {
    const { options } = parseStepContent("multipleChoice", content);
    return options.find((option) => option.text === correctAnswer)?.romanization ?? null;
  }

  if (step.kind === "fillBlank") {
    return parseStepContent("fillBlank", content).romanizations?.[correctAnswer] ?? null;
  }

  return (
    (sentence?.sentence === correctAnswer && sentence.romanization) ||
    (word?.word === correctAnswer && word.romanization) ||
    null
  );
}

/** The bar's right answer, `hidden` from sight where the screen already marks it. */
export function VerdictRightAnswer({
  answer,
  hidden,
  shown,
}: {
  answer: BarAnswer;
  hidden: boolean;
  shown: ShownVerdict;
}) {
  return (
    <>
      <VerdictBarAnswer
        className={hidden ? "sr-only -m-px" : undefined}
        missing={answer.kind === "missing"}
      >
        <BarAnswerText answer={answer} />
      </VerdictBarAnswer>
      {!hidden && <RomanizationText>{getAnswerRomanization(shown)}</RomanizationText>}
    </>
  );
}
