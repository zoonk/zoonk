import "server-only";
import { readClaimEvents } from "../../../learner/facts/claim-events";
import { readOwnedGoal } from "../../../learner/facts/owned-goal";
import { readSavedPlan } from "../../../learner/facts/saved-plan";
import { readTaughtStandInSkills } from "../../../learner/facts/taught-stand-in-skills";
import { toIdKey } from "../../../library/_utils/shared-rows";
import { readLearnerExamBlueprint } from "../../../library/exams/read-exam-blueprint";
import { readPathItems } from "../../../plans/path/path-items";
import { tagViewGoalReads } from "../../_utils/resolve-view-goal";
import { loadSyllabusInput } from "./load-syllabus";

/** Caller must resolve ownership; private-cache keys share one plan/answer snapshot across page readers. */
export async function readSyllabusInput(userId: string, goalId: string, ordered = false) {
  "use cache: private";

  tagViewGoalReads(userId);

  // The plan is read beside the goal and used only once the goal is the learner's.
  const [goal, savedPlan, path] = await Promise.all([
    readOwnedGoal(userId, goalId),
    readSavedPlan(userId, goalId),
    ordered ? readPathItems(userId, goalId) : null,
  ]);

  if (!goal || !savedPlan) {
    return null;
  }

  return loadSyllabusInput(goal, {
    blueprint:
      goal.kind === "exam" && goal.examBlueprintId
        ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
        : null,
    path: path ?? undefined,
    readClaims: (skillIds) => readClaimEvents(userId, goalId, toIdKey(skillIds)),
    savedPlan,
    taughtStandIns: readTaughtStandInSkills(userId, goalId),
  });
}
