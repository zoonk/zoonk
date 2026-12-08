import { type Goal } from "@zoonk/db";
import "server-only";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { getOftenTestedSkillIds } from "./often-tested";

export async function loadOftenTestedSkillIds(
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "language" | "userId"> | null,
): Promise<Set<string>> {
  if (!goal || goal.kind !== "exam" || !goal.examBlueprintId) {
    return new Set();
  }

  const [blueprint, plan] = await Promise.all([
    readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language }),
    readSavedPlan(goal.userId, goal.id),
  ]);

  return getOftenTestedSkillIds({
    frequency: blueprint ? readLearnerExamContent(blueprint).topicFrequency : [],
    skills: parsePlanGraph(plan?.graph).skills,
  });
}
