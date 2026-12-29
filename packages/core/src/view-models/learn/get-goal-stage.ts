import "server-only";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { readStudyZone } from "../../learner/facts/goal-next";
import { getActiveGoal } from "../../learner/get-owned-goal";
import { loadLessonStatus } from "../_utils/goal-day";
import { readPickedStage } from "./_utils/learn-path";
import { type PickedStage } from "./learn-contract";

export type GoalStageResult =
  | { picked: PickedStage; status: "ready" }
  | { status: "goalNotActive" | "notFound" | "planNotReady" | "stageNotFound" | "unauthorized" };

/** One stage of the signed-in learner's goal with its stops, and the road around it. It only reads. */
export async function getGoalStage({
  goalId,
  stageId,
  timeZone,
}: {
  goalId: string;
  stageId: number;
  timeZone?: string;
}): Promise<GoalStageResult> {
  "use cache: private";

  const active = await getActiveGoal(goalId);

  if (active.status !== "ready") {
    return active;
  }

  const { goal, userId } = active;
  const zone = await readStudyZone(userId, goalId, timeZone);
  const result = await readPickedStage({ goalId, stageId, timeZone: zone, userId });

  if (result.status !== "ready") {
    return result;
  }

  const lessonStatus = await loadLessonStatus(result.picked.stage.stops);

  return inLearnerScript(
    { picked: { ...result.picked, lessonStatus }, status: "ready" as const },
    { language: getGoalContentLanguage(goal), userId },
  );
}
