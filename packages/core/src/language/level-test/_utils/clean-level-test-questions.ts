import { findPlainTextProblems, repairPlainText } from "@zoonk/ai/tasks/language/learner-text";
import { type LevelTestQuestion } from "@zoonk/ai/tasks/language/level-test-bank";
import { type LevelTestConfirmation } from "@zoonk/ai/tasks/language/level-test-confirmations";

export function cleanLevelTestQuestions<Question extends LevelTestQuestion | LevelTestConfirmation>(
  questions: readonly Question[],
): Question[] {
  return questions.flatMap((item) => {
    const options = item.options.map(repairPlainText);

    const cleaned = {
      ...item,
      options,
      passage: repairPlainText(item.passage),
      question: repairPlainText(item.question),
    };

    return new Set(options.map((option) => option.trim())).size === options.length &&
      findPlainTextProblems(cleaned).length === 0
      ? [cleaned]
      : [];
  });
}
