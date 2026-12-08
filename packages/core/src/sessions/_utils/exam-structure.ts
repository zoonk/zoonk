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

/** Includes only chosen exam options; dayMinutes bounds a class test's short mock. */
export async function loadExamStructure(
  goal: Pick<Goal, "examBlueprintId" | "id" | "language">,
  {
    blueprint: knownBlueprint,
    dayMinutes,
    picks: knownPicks,
    tx = prisma,
  }: {
    blueprint?: LearnerExamBlueprint | null | Promise<LearnerExamBlueprint | null>;
    dayMinutes?: number | null;
    picks?: ExamPicks;
    tx?: TransactionClient;
  } = {},
): Promise<ExamStructure | null> {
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

  return blueprint ? readMockStructure({ blueprint, dayMinutes, picks }) : null;
}
