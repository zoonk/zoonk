import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { getOptionId, shuffleAnswerOptions } from "../_utils/answer-options";
import { type StepContentByKind } from "../steps/contract/step-contract";

/** A question of an exam's own kind. It belongs to none of the map's ideas, which would answer it. */
type DrawnQuestion = {
  [Kind in "check" | "typedAnswer"]: {
    content: StepContentByKind[Kind];
    ideaIndex: null;
    kind: Kind;
  };
}["check" | "typedAnswer"];

type Question = NonNullable<DrawnLesson["questions"]>[number];

/** Shuffled, so where the right one is says nothing. */
export function toAnswerOptions(answers: Question["answers"]) {
  return shuffleAnswerOptions(
    answers.map(({ right, text, why }) => ({ isCorrect: right, reason: why, text })),
  ).map((option, index) => ({ ...option, id: getOptionId(index) }));
}

export function toExamQuestions({
  questions = [],
}: Pick<DrawnLesson, "questions">): DrawnQuestion[] {
  return questions.map(({ answers, ask, text }) => ({
    content: {
      basis: null,
      ...(text && { context: text }),
      options: toAnswerOptions(answers),
      question: ask,
    },
    ideaIndex: null,
    kind: "check",
  }));
}

/** One right answer to type: the same words are the key, the sample and all there is to say. */
export function toWrittenQuestions({
  written = [],
}: Pick<DrawnLesson, "written">): DrawnQuestion[] {
  return written.map(({ accepted, answer, ask, text, why }) => ({
    content: {
      acceptedAnswers: [...new Set([answer, ...accepted])],
      basis: null,
      ...(text && { context: text }),
      keyPoints: [answer],
      question: ask,
      reason: why,
      sampleAnswer: answer,
    },
    ideaIndex: null,
    kind: "typedAnswer",
  }));
}
