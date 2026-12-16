import {
  type FillBlankStepContent,
  type MatchColumnsStepContent,
  type MultipleChoiceStepContent,
} from "../../library/steps/contract/language-exercises";
import { type AcceptedArrangeWords, matchesAcceptedArrangeWords } from "./arrange-words-answers";
import { matchCredit } from "./match-credit";

export type AnswerResult = {
  score?: number;
  correctAnswer: string | null;
  isCorrect: boolean;
  isCanonicalOrder?: boolean;
  feedback: string | null;
};

/** The template with each blank filled in order, as the learner reads it back. */
export function fillBlankSentence(template: string, words: string[]): string {
  return template
    .split("[BLANK]")
    .map((segment, index) => `${segment}${words[index] ?? ""}`)
    .join("");
}

export function checkMultipleChoiceAnswer(
  content: MultipleChoiceStepContent,
  selectedOptionId: string,
): AnswerResult {
  const correct = content.options.find((opt) => opt.isCorrect);
  const correctAnswer = correct?.text ?? null;
  const option = content.options.find((item) => item.id === selectedOptionId);

  if (!option) {
    return { correctAnswer, feedback: null, isCorrect: false };
  }

  // An option stored with no words of its own still gets an explanation: why the right one is right.
  const feedback = option.feedback.trim() || correct?.feedback.trim() || null;

  return { correctAnswer, feedback, isCorrect: option.isCorrect };
}

export function checkFillBlankAnswer(
  content: FillBlankStepContent,
  userAnswers: string[],
): AnswerResult {
  const correctAnswer = fillBlankSentence(content.template, content.answers);
  const isSameLength = content.answers.length === userAnswers.length;

  const isCorrect =
    isSameLength &&
    content.answers.every(
      (answer, index) => answer.toLowerCase() === (userAnswers[index] ?? "").trim().toLowerCase(),
    );

  return { correctAnswer, feedback: content.feedback, isCorrect };
}

export function checkSingleMatchPair(
  content: MatchColumnsStepContent,
  pair: { left: string; right: string },
): boolean {
  return content.pairs.some(
    (correct) => correct.left === pair.left && correct.right === pair.right,
  );
}

/** Duplicate label pairs are valid; JSON keys preserve multiplicity without delimiter collisions. */
function getSortedMatchPairKeys(pairs: { left: string; right: string }[]): string[] {
  return pairs.map((pair) => JSON.stringify([pair.left, pair.right])).toSorted();
}

function hasSameMatchPairCounts({
  correctPairs,
  userPairs,
}: {
  correctPairs: { left: string; right: string }[];
  userPairs: { left: string; right: string }[];
}): boolean {
  const correctKeys = getSortedMatchPairKeys(correctPairs);
  const userKeys = getSortedMatchPairKeys(userPairs);

  return (
    correctKeys.length === userKeys.length &&
    correctKeys.every((key, index) => key === userKeys[index])
  );
}

export function checkMatchColumnsAnswer(
  content: MatchColumnsStepContent,
  userPairs: { left: string; right: string }[],
  mistakes: number,
): AnswerResult {
  const complete = hasSameMatchPairCounts({ correctPairs: content.pairs, userPairs });
  const credit = matchCredit({ complete, mistakes, total: content.pairs.length });

  return {
    correctAnswer: null,
    feedback: null,
    isCorrect: (complete && mistakes === 0) || credit !== null,
    ...(credit && { score: credit.score }),
  };
}

export function checkTranslationAnswer(
  correctWordId: string,
  selectedOptionId: string,
  correctWord?: string,
): AnswerResult {
  return {
    correctAnswer: correctWord ?? null,
    feedback: null,
    isCorrect: correctWordId === selectedOptionId,
  };
}

export function checkArrangeWordsAnswer(
  accepted: AcceptedArrangeWords,
  userWords: string[],
): AnswerResult {
  const isCorrect = matchesAcceptedArrangeWords(accepted, userWords);

  const isCanonicalOrder = matchesAcceptedArrangeWords(
    { ...accepted, sequences: accepted.sequences.slice(0, 1) },
    userWords,
  );

  return { correctAnswer: null, feedback: null, isCanonicalOrder, isCorrect };
}
