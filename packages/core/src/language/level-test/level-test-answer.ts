import { matchesExpectedAnswer } from "../../library/activities/templates/_utils/grade-interaction";
import {
  type LevelTestAnswerInput,
  type LevelTestConfirmation,
  type LevelTestQuestion,
} from "./level-test-contract";

type Answer = { input: LevelTestAnswerInput; question: LevelTestConfirmation | LevelTestQuestion };

export function isValidLevelTestAnswer({ input, question }: Answer): boolean {
  const indices = input.answerIndices;
  const confirmation = "answerIndices" in question;

  return !(
    (input.audioDeferred && (input.answerIndex !== null || indices || input.skipped)) ||
    ((input.skipped || input.audioDeferred) && question.skill !== "listening") ||
    (confirmation && input.answerIndex !== null) ||
    (!confirmation && indices) ||
    indices?.some((index) => index >= question.options.length)
  );
}

export function gradeLevelTestAnswer({ input, question }: Answer): boolean | null {
  if ("answerIndex" in question) {
    return input.answerIndex === null ? null : input.answerIndex === question.answerIndex;
  }

  if (!input.answerIndices) {
    return null;
  }

  return matchesExpectedAnswer(
    { ids: question.answerIndices.map(String), kind: "selection" },
    { ids: input.answerIndices.map(String), kind: "selection" },
  );
}
