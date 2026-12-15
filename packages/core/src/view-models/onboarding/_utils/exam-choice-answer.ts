import { type Goal, type TransactionClient } from "@zoonk/db";
import "server-only";
import { findOfferedChoices } from "../../../exams/choices/choose-exam-option";
import { findNamedChoices } from "../../../exams/choices/named-exam-choices";
import {
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../../library/exams/words/learner-exam";
import { type PathOperation } from "../../../plans/path/path-operations";
import { type PlanState } from "../../../plans/path/plan-state";
import { type OnboardingAnswerInput } from "../onboarding-contract";

async function findNamedChoiceOperations({
  goal,
  state,
  tx,
}: {
  goal: Goal;
  state: PlanState;
  tx: TransactionClient;
}): Promise<PathOperation[]> {
  const blueprint =
    goal.kind === "exam" && goal.examBlueprintId
      ? await loadLearnerBlueprint(
          { examBlueprintId: goal.examBlueprintId, language: goal.language, wording: "store" },
          tx,
        )
      : null;

  const structure = readLearnerExamStructure(blueprint);

  return structure
    ? findNamedChoices({ goal, picks: state.settings, structure }).map((choice) => ({
        kind: "setExamChoice" as const,
        ...choice,
      }))
    : [];
}

/**
 * The exam's options an answer settles: the ones the learner picked on the choice's screen, or
 * any that the words of another answer name, such as the position they typed. Null when a pick
 * isn't one the exam offers. `goal` carries the details with the answer.
 */
export async function getExamChoiceOperations({
  goal,
  input,
  state,
  tx,
}: {
  goal: Goal;
  input: OnboardingAnswerInput;
  state: PlanState;
  tx: TransactionClient;
}): Promise<PathOperation[] | null> {
  if (input.question !== "examChoice") {
    return findNamedChoiceOperations({ goal, state, tx });
  }

  if (!input.choices) {
    return [];
  }

  const offered = await findOfferedChoices({
    choices: input.choices,
    db: tx,
    goal,
    picks: state.settings,
  });

  return offered && offered.map((choice) => ({ kind: "setExamChoice" as const, ...choice }));
}
