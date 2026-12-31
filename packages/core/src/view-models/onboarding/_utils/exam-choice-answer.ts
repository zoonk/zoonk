import { type Goal, type TransactionClient } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { findOfferedChoices } from "../../../exams/choices/choose-exam-option";
import { type ExamChoice, type ExamPicks, isSamePick } from "../../../exams/choices/exam-choices";
import { findNamedChoices } from "../../../exams/choices/named-exam-choices";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import {
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../../library/exams/words/learner-exam";
import { type PathOperation } from "../../../plans/path-plan-contract";
import { type PlanState } from "../../../plans/path/plan-state";
import { type OnboardingAnswerInput } from "../onboarding-contract";
import { getAnsweredQuestions } from "../onboarding-steps";

/** The options an answer settles, on the plan once it lets go of what the answer took back. */
type SettledChoices = { operations: PathOperation[]; state: PlanState };

/** A job answered again takes the option it names in the place of the one picked before it. */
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

/**
 * A pick the learner's words made goes when the words do: a job that no longer names an option has
 * them choose it again. One they picked on the choice's own screen stays.
 */
function keepNamedPicks({
  before,
  goal,
  picks,
  structure,
}: {
  before: Goal;
  goal: Goal;
  picks: ExamPicks;
  structure: ExamStructure;
}): ExamChoice[] {
  const { details } = before;

  if (getAnsweredQuestions(isJsonObject(details) ? details : {}).includes("examChoice")) {
    return [...picks.examChoices];
  }

  const unpicked = { ...picks, examChoices: [] };
  const said = findNamedChoices({ goal: before, picks: unpicked, structure });
  const says = findNamedChoices({ goal, picks: unpicked, structure });

  return picks.examChoices.filter(
    (pick) =>
      !said.some((choice) => isSamePick(choice, pick)) ||
      says.some((choice) => isSamePick(choice, pick)),
  );
}

async function settleNamedChoices({
  before,
  goal,
  input,
  state,
  tx,
}: {
  before: Goal;
  goal: Goal;
  input: OnboardingAnswerInput;
  state: PlanState;
  tx: TransactionClient;
}): Promise<SettledChoices> {
  const blueprint =
    goal.kind === "exam" ? await loadLearnerBlueprint({ ...goal, wording: "store" }, tx) : null;

  const structure = readLearnerExamStructure(blueprint);

  if (!structure) {
    return { operations: [], state };
  }

  const picks = {
    ...state.settings,
    examChoices: keepNamedPicks({ before, goal, picks: state.settings, structure }),
  };

  const named = [
    ...findNamedChoices({ goal, picks, structure }),
    ...findCorrectedChoices({ input, picks, structure }),
  ];

  return {
    operations: named.map((choice) => ({ kind: "setExamChoice" as const, ...choice })),
    state: { ...state, settings: picks },
  };
}

/**
 * The exam's options an answer settles: the ones the learner picked on the choice's screen, or
 * any that the words of another answer name, such as the position they typed. Null when a pick
 * isn't one the exam offers.
 */
export async function settleExamChoices({
  before,
  goal,
  input,
  state,
  tx,
}: {
  before: Goal;
  /** With the answer in its details. */
  goal: Goal;
  input: OnboardingAnswerInput;
  state: PlanState;
  tx: TransactionClient;
}): Promise<SettledChoices | null> {
  if (input.question !== "examChoice") {
    return settleNamedChoices({ before, goal, input, state, tx });
  }

  if (!input.choices) {
    return { operations: [], state };
  }

  const offered = await findOfferedChoices({
    choices: input.choices,
    db: tx,
    goal,
    picks: state.settings,
  });

  return (
    offered && {
      operations: offered.map((choice) => ({ kind: "setExamChoice" as const, ...choice })),
      state,
    }
  );
}
