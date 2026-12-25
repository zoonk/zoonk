import { type Goal } from "@zoonk/db";
import "server-only";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
} from "../../library/exams/words/learner-exam";
import { type GoalDateKind, getGoalDateKind } from "./exam-calendar";

export async function loadGoalDateKind(
  goal: Pick<
    Goal,
    "createdAt" | "details" | "examBlueprintId" | "kind" | "language" | "targetDate" | "timezone"
  >,
  knownBlueprint?: LearnerExamBlueprint | null,
): Promise<GoalDateKind> {
  if (goal.kind !== "exam" || !goal.targetDate) {
    return { earlierNotice: false, estimated: false, namedMonth: false };
  }

  const blueprint =
    knownBlueprint === undefined ? await loadLearnerBlueprint(goal) : knownBlueprint;

  return getGoalDateKind({ blueprint, goal });
}
