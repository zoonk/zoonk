import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import "server-only";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { loadExamPicks } from "../../exams/choices/load-exam-choices";
import { readMockStructure } from "../../exams/mocks/_utils/read-mock-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
} from "../../library/exams/words/learner-exam";

type ExamGoal = Pick<Goal, "examBlueprintId" | "id" | "language">;

type ExamInputs = {
  blueprint?: LearnerExamBlueprint | null | Promise<LearnerExamBlueprint | null>;
  picks?: ExamPicks;
  tx?: TransactionClient;
};

export async function loadExamFacts(
  goal: ExamGoal,
  { blueprint: knownBlueprint, picks: knownPicks, tx = prisma }: ExamInputs = {},
) {
  if (!goal.examBlueprintId) {
    return null;
  }

  const examBlueprintId = goal.examBlueprintId;

  const [blueprint, picks] = await readDatabaseFacts(
    tx,
    () =>
      knownBlueprint === undefined
        ? loadLearnerBlueprint({ examBlueprintId, language: goal.language }, tx)
        : knownBlueprint,
    () => knownPicks ?? loadExamPicks(goal.id, tx),
  );

  return blueprint ? { blueprint, picks } : null;
}

/** Includes only chosen exam options. */
export async function loadExamStructure(
  goal: ExamGoal,
  inputs?: ExamInputs,
): Promise<ExamStructure | null> {
  const facts = await loadExamFacts(goal, inputs);
  return facts ? readMockStructure(facts) : null;
}
