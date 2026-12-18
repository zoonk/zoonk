import { type ExamBlueprint, type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import "server-only";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import {
  type LearnerBlueprint,
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { type ExamChoiceView } from "./exam-choice-contract";
import { listExamChoiceViews } from "./exam-choice-views";
import { type ExamPicks, findPartAreas, readExamPicks } from "./exam-choices";

export async function loadExamPicks(
  goalId: string,
  tx: TransactionClient = prisma,
): Promise<ExamPicks> {
  const plan = await tx.plan.findUnique({ select: { settings: true }, where: { goalId } });
  return readExamPicks(plan?.settings);
}

async function loadStructure(
  examBlueprintId: string | null,
  language: string,
  knownBlueprint?: LearnerBlueprint<Pick<ExamBlueprint, "structure">> | null,
  tx?: TransactionClient,
): Promise<ExamStructure | null> {
  if (!examBlueprintId) {
    return null;
  }

  const blueprint =
    knownBlueprint === undefined
      ? await (tx
          ? loadLearnerBlueprint({ examBlueprintId, language }, tx)
          : readLearnerExamBlueprint({ blueprintId: examBlueprintId, language }))
      : knownBlueprint;

  return readLearnerExamStructure(blueprint);
}

export async function loadExamChoiceViews({
  blueprint,
  goal,
  picks,
}: {
  blueprint?: LearnerBlueprint<Pick<ExamBlueprint, "structure">> | null;
  goal: Pick<Goal, "examBlueprintId" | "language">;
  picks: ExamPicks;
}): Promise<ExamChoiceView[]> {
  const structure = await loadStructure(goal.examBlueprintId, goal.language, blueprint);
  return structure ? listExamChoiceViews({ picks, structure }) : [];
}

export async function loadPartAreas({
  areas,
  examBlueprintId,
  language,
  tx,
}: {
  areas: readonly string[];
  examBlueprintId: string | null;
  language: string;
  tx?: TransactionClient;
}): Promise<Map<string, string>> {
  const structure = await loadStructure(examBlueprintId, language, undefined, tx);
  return structure ? findPartAreas({ areas, structure }) : new Map();
}
