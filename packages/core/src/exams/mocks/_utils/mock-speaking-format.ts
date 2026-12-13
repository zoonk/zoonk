import "server-only";
import { type Goal } from "@zoonk/db";
import { readGoalSpeakingFormat } from "../../../language/exam-speaking/_utils/exam-speaking-setup";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { type LearnerExamBlueprint } from "../../../library/exams/words/learner-exam";

export function readMockSpeakingFormat({
  blueprint,
  goal,
  structure,
}: {
  blueprint: LearnerExamBlueprint | null;
  goal: Goal;
  structure: ExamStructure | null;
}) {
  if (!structure?.mock?.sections.some(({ kind }) => kind === "speaking")) {
    return null;
  }

  return readGoalSpeakingFormat({
    ...goal,
    examBlueprint: blueprint ? { name: blueprint.officialName ?? blueprint.name } : null,
  });
}
