import "server-only";
import { getStudyTimeZone } from "@/lib/learner/learner-clock";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getGoalNext } from "@zoonk/core/sets/get-goal-next";
import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { type ShownStop, findShownStop } from "@zoonk/learn/session/set-stops";

/** A stop the goal shows, as the requests that start and skip it name it. */
export type GoalShownStop = ShownStop & { goalId: string };

async function readStop(matches: (stop: GoalStop) => boolean): Promise<GoalShownStop | null> {
  const goalId = await getActiveGoalId();
  const result = goalId ? await getGoalNext({ goalId, timeZone: await getStudyTimeZone() }) : null;

  if (!goalId || result?.status !== "ready") {
    return null;
  }

  const shown = findShownStop(result.next, matches);
  return shown && { ...shown, goalId };
}

/** The stop a task's screen plays, when the learner can skip it; null for a task outside the set. */
export function readStopSkip(matches: (stop: GoalStop) => boolean): Promise<GoalShownStop | null> {
  return readStop((stop) => stop.canSkip && matches(stop));
}

/** The stop of the open goal that holds a block; null once no stop holds it. */
export function readBlockStop(blockId: string): Promise<GoalShownStop | null> {
  return readStop((stop) => stop.blockId === blockId);
}

export function readBlockSkip(blockId: string | null | undefined): Promise<GoalShownStop | null> {
  return blockId ? readStopSkip((stop) => stop.blockId === blockId) : Promise.resolve(null);
}
