import "server-only";
import { type Goal, type TransactionClient, db } from "@zoonk/db";
import { readTestedLanguage } from "../../library/exams/blueprint-language";
import { WITH_EXAM } from "../../library/exams/exam-reading";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
  toLearnerExamGoal,
} from "../../library/exams/words/learner-exam";
import { formatExamName } from "../exam-name";
import { type ListeningPart, listListeningParts } from "./listening-parts";

export type ListeningExam = {
  blueprintId: string;
  language: string;
  name: string;
  parts: ListeningPart[];
  scriptLanguage: string;
};

export type ListeningGoal = Pick<Goal, "kind" | "language" | "targetLanguage"> & {
  examBlueprint: LearnerExamBlueprint | null;
};

export function toListeningExam(goal: ListeningGoal): ListeningExam | null {
  const blueprint = goal.examBlueprint;

  if (goal.kind !== "exam" || blueprint?.visibility !== "public") {
    return null;
  }

  const scriptLanguage = readTestedLanguage(blueprint.structure) ?? goal.targetLanguage;
  const parts = listListeningParts(readLearnerExamContent(blueprint).structure);

  if (!scriptLanguage || parts.length === 0) {
    return null;
  }

  return {
    blueprintId: blueprint.id,
    language: goal.language,
    name: formatExamName(blueprint),
    parts,
    scriptLanguage,
  };
}

export async function loadListeningExam(
  goalId: string,
  tx: TransactionClient = db,
  wording?: "read" | "store",
): Promise<ListeningExam | null> {
  const goal = await tx.query.goals.findFirst({
    columns: { kind: true, language: true, targetLanguage: true },
    where: { id: goalId },
    with: { examBlueprint: { with: WITH_EXAM } },
  });

  return goal ? toListeningExam(await toLearnerExamGoal(goal, tx, wording)) : null;
}
