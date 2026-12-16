import { choiceIndexes, showChoices } from "../../../sessions/_utils/choice-order";
import { type LevelTestAnswerInput } from "../level-test-contract";

type LevelTestShowing = {
  /** Missing for a goal's first test, from onboarding, which has no attempt of its own. */
  attemptId: string | undefined;
  goalId: string;
  language?: string;
  sortsOptions?: boolean;
  question: { id: string; options: readonly string[] };
};

/** Each attempt shows a question's options in its own order, so a retake tests what they say rather than where they were. */
function choiceShowing({
  attemptId,
  goalId,
  question,
  language = "en",
  sortsOptions,
}: LevelTestShowing) {
  return {
    items: question.options,
    language,
    seed: `level-test:${attemptId ?? goalId}:${question.id}`,
    sortsOptions,
  };
}

export function showLevelTestOptions(showing: LevelTestShowing): string[] {
  return showChoices(choiceShowing(showing));
}

/** The answer with each tapped place turned into its bank index: answers are graded and saved in bank order. */
export function toBankAnswer({
  input,
  ...showing
}: LevelTestShowing & { input: LevelTestAnswerInput }): LevelTestAnswerInput {
  const order = choiceIndexes(choiceShowing(showing));

  const toBank = (index: number) => order[index] ?? index;

  return {
    ...input,
    answerIndex: input.answerIndex === null ? null : toBank(input.answerIndex),
    ...(input.answerIndices && { answerIndices: input.answerIndices.map(toBank) }),
  };
}
