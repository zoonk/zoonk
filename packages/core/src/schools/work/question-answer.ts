import { z } from "zod";
import { studyAnswerInputSchema } from "../../sessions/contract";
import { type GivenQuestion } from "./assignment-content";
import { TRUE_FALSE } from "./question-choices";

const MAX_WRITTEN_ANSWER = 20_000;

/** Places name the choices as they're saved with the question. */
export const questionAnswerSchema = z.union([
  studyAnswerInputSchema.shape.answer,
  z.strictObject({ text: z.string().max(MAX_WRITTEN_ANSWER) }),
]);

export type QuestionAnswer = z.infer<typeof questionAnswerSchema>;

/** A place the version never showed stays out of range, so it can only be wrong. */
function toSaved(choices: readonly number[], shown: number): number {
  return choices[shown] ?? choices.length;
}

/**
 * A screen, a card and a sheet all say which choice was picked by where it stood in the student's
 * version. This is the one place that turns it into the saved question's own places.
 */
export function readShownAnswer({
  answer,
  choices,
  question,
}: {
  answer: QuestionAnswer;
  choices: readonly number[];
  question: GivenQuestion;
}): QuestionAnswer {
  if ("selectedIndex" in answer) {
    const selectedIndex = toSaved(choices, answer.selectedIndex);
    const isTrue = question.format === "trueFalse" ? TRUE_FALSE[selectedIndex] : undefined;
    return isTrue === undefined ? { selectedIndex } : { isTrue };
  }

  if ("selectedIndexes" in answer) {
    return { selectedIndexes: answer.selectedIndexes.map((index) => toSaved(choices, index)) };
  }

  if ("matches" in answer) {
    return {
      matches: answer.matches.map((index) => toSaved(choices, index)),
      ...(answer.misses && {
        misses: answer.misses.map((miss) => ({ ...miss, right: toSaved(choices, miss.right) })),
      }),
    };
  }

  return "order" in answer
    ? { order: answer.order.map((index) => toSaved(choices, index)) }
    : answer;
}
