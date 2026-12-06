import { type LessonSpecParams } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import "server-only";
import { type GoalKind } from "@zoonk/db";
import { toItemExam } from "../../lookahead/item-exam";
import { type LearnerExamBlueprint } from "./words/learner-exam";

export type CandidateExam = NonNullable<LessonSpecParams["exams"]>[number];

export function toCandidateExam(blueprint: LearnerExamBlueprint): CandidateExam {
  const { name, style } = toItemExam(blueprint);
  return { name, style };
}

export function toGoalCandidateExams({
  blueprint,
  kind,
}: {
  blueprint: LearnerExamBlueprint | null;
  kind: GoalKind;
}): CandidateExam[] {
  return kind === "exam" && blueprint && !blueprint.ownerId ? [toCandidateExam(blueprint)] : [];
}
