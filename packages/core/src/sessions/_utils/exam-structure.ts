import "server-only";
import { type ExamBlueprint, type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { loadExamPicks } from "../../exams/choices/load-exam-choices";
import { readMockStructure } from "../../exams/mocks/_utils/read-mock-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";

/** Includes only chosen exam options; dayMinutes bounds a class test's short mock. */
export async function loadExamStructure(
  goal: Pick<Goal, "examBlueprintId" | "id">,
  {
    blueprint: knownBlueprint,
    dayMinutes,
    picks: knownPicks,
    tx = prisma,
  }: {
    blueprint?: ExamBlueprint | null | Promise<ExamBlueprint | null>;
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
        ? tx.examBlueprint.findUnique({ where: { id: examBlueprintId } })
        : knownBlueprint,
    () => knownPicks ?? loadExamPicks(goal.id, tx),
  );

  return blueprint ? readMockStructure({ blueprint, dayMinutes, picks }) : null;
}
