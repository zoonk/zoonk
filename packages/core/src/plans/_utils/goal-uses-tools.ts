import { type ExamBlueprint, type Goal, type TransactionClient, db } from "@zoonk/db";
import "server-only";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  type LearnerBlueprint,
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";

export function usesTools({
  examStructure,
  kind,
}: {
  examStructure: ExamStructure | null;
  kind: Goal["kind"];
}): boolean {
  if (kind !== "exam") {
    return true;
  }

  const formats = examStructure?.formats ?? [];
  return formats.some((format) => format.kind === "practical");
}

export async function goalUsesTools(
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language">,
  known?: LearnerBlueprint<Pick<ExamBlueprint, "structure">> | null,
  client: TransactionClient = db,
): Promise<boolean> {
  if (goal.kind !== "exam" || !goal.examBlueprintId) {
    return usesTools({ examStructure: null, kind: goal.kind });
  }

  const blueprint =
    known === undefined
      ? await loadLearnerBlueprint(
          { examBlueprintId: goal.examBlueprintId, language: goal.language },
          client,
        )
      : known;

  return usesTools({ examStructure: readLearnerExamStructure(blueprint), kind: goal.kind });
}
