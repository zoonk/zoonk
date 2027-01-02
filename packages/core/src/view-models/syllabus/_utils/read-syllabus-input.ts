import "server-only";
import { readClaimEvents } from "../../../learner/facts/claim-events";
import { readAdmittedGoal } from "../../../learner/facts/owned-goal";
import { readSavedPlan } from "../../../learner/facts/saved-plan";
import { toIdKey } from "../../../library/_utils/shared-rows";
import { readGoalBlueprint } from "../../../library/exams/read-exam-blueprint";
import { readPathItems } from "../../../plans/path/path-items";
import { tagViewGoalReads } from "../../_utils/resolve-view-goal";
import { loadSyllabusInput } from "./load-syllabus";

/** Caller must resolve ownership. For a capability that reads it once, inside its own private cache. */
export async function loadOwnSyllabusInput(userId: string, goalId: string) {
  tagViewGoalReads(userId);

  // The plan is read beside the goal and used only once the goal is the learner's.
  const [goal, savedPlan, path] = await Promise.all([
    readAdmittedGoal(userId, goalId),
    readSavedPlan(userId, goalId),
    readPathItems(userId, goalId),
  ]);

  if (!goal || !savedPlan) {
    return null;
  }

  return loadSyllabusInput(goal, {
    blueprint: goal.kind === "exam" ? readGoalBlueprint(goal) : null,
    path: path ?? undefined,
    readClaims: (skillIds) => readClaimEvents(userId, goalId, toIdKey(skillIds)),
    savedPlan,
  });
}

/** Caller must resolve ownership; private-cache keys share one plan/answer snapshot across page readers. */
export async function readSyllabusInput(userId: string, goalId: string) {
  "use cache: private";

  return loadOwnSyllabusInput(userId, goalId);
}
