import { type KeyFlaw, type TestCase, keyFlawSchema } from "@/lib/types";
import { type LevelTestQuestion } from "@zoonk/ai/tasks/language/level-test-bank";
import controls from "../../../datasets/controls/level-test-bank.json" with { type: "json" };

export type Finding = { criterion: string; problem: string; severity: "major"; keyFlaw?: KeyFlaw };

export function reviewedFinding({
  itemLocator,
  question,
  userInput: { learnerLanguage, targetLanguage },
}: {
  itemLocator: string;
  question: LevelTestQuestion;
  userInput: TestCase["userInput"];
}): Finding | undefined {
  const { answerIndex, level, options, passage, skill } = question;

  const item = JSON.stringify({
    answerIndex,
    level,
    options,
    passage,
    question: question.question,
    skill,
  });

  const pair = controls.pairs.find(
    ({ input, flawed }) =>
      input.learnerLanguage === learnerLanguage &&
      input.targetLanguage === targetLanguage &&
      flawed === item,
  );

  if (!pair) {
    return undefined;
  }

  return {
    criterion: pair.criterion,
    keyFlaw: pair.keyKind
      ? {
          itemLocator,
          keyedAnswer: question.options[question.answerIndex] ?? "",
          kind: keyFlawSchema.shape.kind.parse(pair.keyKind),
          workedAnswer: pair.defect,
        }
      : undefined,
    problem: `${itemLocator}: ${pair.defect}`,
    severity: "major",
  };
}
