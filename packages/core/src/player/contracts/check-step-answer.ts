import { parseStepContent } from "../../library/steps/contract/step-contract";
import { type SelectedAnswer } from "./_utils/selected-answer-schema";
import { buildAcceptedArrangeWordSequences } from "./arrange-words-answers";
import {
  type AnswerResult,
  checkArrangeWordsAnswer,
  checkFillBlankAnswer,
  checkMatchColumnsAnswer,
  checkMultipleChoiceAnswer,
  checkTranslationAnswer,
} from "./check-answer";
import { type ExerciseKind } from "./exercise-content";

export type CheckableStep = {
  content: unknown;
  kind: ExerciseKind;
  sentence?: {
    explanation?: string | null;
    otherSentenceOrders: string[][];
    otherTranslationOrders: string[][];
    sentence: string;
    translation: string;
  } | null;
  word?: { id: string; word?: string } | null;
};

function checkMultipleChoiceStep(step: CheckableStep, answer: SelectedAnswer): AnswerResult | null {
  if (step.kind !== "multipleChoice" || answer.kind !== "multipleChoice") {
    return null;
  }

  return checkMultipleChoiceAnswer(
    parseStepContent("multipleChoice", step.content),
    answer.selectedOptionId,
  );
}

function checkFillBlankStep(step: CheckableStep, answer: SelectedAnswer): AnswerResult | null {
  if (step.kind !== "fillBlank" || answer.kind !== "fillBlank") {
    return null;
  }

  return checkFillBlankAnswer(parseStepContent("fillBlank", step.content), answer.userAnswers);
}

function checkMatchColumnsStep(step: CheckableStep, answer: SelectedAnswer): AnswerResult | null {
  if (step.kind !== "matchColumns" || answer.kind !== "matchColumns") {
    return null;
  }

  return checkMatchColumnsAnswer(
    parseStepContent("matchColumns", step.content),
    answer.userPairs,
    answer.mistakes,
  );
}

function checkTranslationStep(step: CheckableStep, answer: SelectedAnswer): AnswerResult | null {
  if (step.kind !== "translation" || answer.kind !== "translation" || !step.word) {
    return null;
  }

  return checkTranslationAnswer(step.word.id, answer.selectedOptionId, step.word.word);
}

function checkSentenceStep(step: CheckableStep, answer: SelectedAnswer): AnswerResult | null {
  if (
    (answer.kind !== "reading" && answer.kind !== "reply") ||
    step.kind !== answer.kind ||
    !step.sentence
  ) {
    return null;
  }

  const acceptedWords = buildAcceptedArrangeWordSequences({
    kind: answer.kind,
    otherOrders: step.sentence.otherSentenceOrders,
    text: step.sentence.sentence,
  });

  const result = checkArrangeWordsAnswer(acceptedWords, answer.arrangedWords);

  return {
    ...result,
    correctAnswer: step.sentence.sentence,
    feedback: step.sentence.explanation ?? null,
  };
}

function checkListeningStep(step: CheckableStep, answer: SelectedAnswer): AnswerResult | null {
  if (step.kind !== "listening" || answer.kind !== "listening" || !step.sentence) {
    return null;
  }

  const acceptedWords = buildAcceptedArrangeWordSequences({
    kind: "listening",
    otherOrders: step.sentence.otherTranslationOrders,
    text: step.sentence.translation,
  });

  const result = checkArrangeWordsAnswer(acceptedWords, answer.arrangedWords);

  return {
    ...result,
    correctAnswer: step.sentence.translation,
    feedback: step.sentence.explanation ?? null,
  };
}

export function checkStepAnswer(step: CheckableStep, answer: SelectedAnswer): AnswerResult | null {
  switch (step.kind) {
    case "fillBlank":
      return checkFillBlankStep(step, answer);
    case "listening":
      return checkListeningStep(step, answer);
    case "matchColumns":
      return checkMatchColumnsStep(step, answer);
    case "multipleChoice":
      return checkMultipleChoiceStep(step, answer);
    case "reading":
    case "reply":
      return checkSentenceStep(step, answer);
    case "translation":
      return checkTranslationStep(step, answer);
    case "alphabet":
    case "vocabulary":
      return null;
    default:
      return null;
  }
}
