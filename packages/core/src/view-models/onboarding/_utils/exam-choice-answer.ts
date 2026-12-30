import { type Goal, type TransactionClient } from "@zoonk/db";
import "server-only";
import { findOfferedChoices } from "../../../exams/choices/choose-exam-option";
import { type ExamChoice, type ExamPicks } from "../../../exams/choices/exam-choices";
import { findNamedChoices } from "../../../exams/choices/named-exam-choices";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import {
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../../library/exams/words/learner-exam";
import { type PathOperation } from "../../../plans/path-plan-contract";
import { type PlanState } from "../../../plans/path/plan-state";
import { type OnboardingAnswerInput } from "../onboarding-contract";

/** A job answered again takes its own option in the place of the one the job before it named. */
function findCorrectedChoices({
  input,
  picks,
  structure,
}: {
  input: OnboardingAnswerInput;
  picks: ExamPicks;
  structure: ExamStructure;
}): ExamChoice[] {
  if (input.question !== "target" || !input.target) {
    return [];
  }

  const picked = new Set(picks.examChoices.map(({ group }) => group));
  const goal = { details: { targetPosition: input.target } };

  return findNamedChoices({ goal, picks: { ...picks, examChoices: [] }, structure }).filter(
    ({ group }) => picked.has(group),
  );
}

async function findNamedChoiceOperations({
  goal,
  input,
  state,
  tx,
}: {
  goal: Goal;
  input: OnboardingAnswerInput;
  state: PlanState;
  tx: TransactionClient;
}): Promise<PathOperation[]> {
  const blueprint =
    goal.kind === "exam" ? await loadLearnerBlueprint({ ...goal, wording: "store" }, tx) : null;

  const structure = readLearnerExamStructure(blueprint);

  if (!structure) {
    return [];
  }

  const picks = state.settings;

  const named = [
    ...findNamedChoices({ goal, picks, structure }),
    ...findCorrectedChoices({ input, picks, structure }),
  ];

  return named.map((choice) => ({ kind: "setExamChoice" as const, ...choice }));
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
    return findNamedChoiceOperations({ goal, input, state, tx });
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
