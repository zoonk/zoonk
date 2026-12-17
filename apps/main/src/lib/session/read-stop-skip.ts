import "server-only";
import { getStudyTimeZone } from "@/lib/learner/learner-clock";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getNextStops } from "@zoonk/learn/session/set-stops";

/** A stop of what the goal has next, as the requests that start and skip it name it. */
export type ShownStop = { goalId: string; stop: GoalStop };

async function readStop(matches: (stop: GoalStop) => boolean): Promise<ShownStop | null> {
  const goalId = await getActiveGoalId();
  const result = goalId ? await getGoalNext({ goalId, timeZone: await getStudyTimeZone() }) : null;

  if (!goalId || result?.status !== "ready") {
    return null;
  }

  const stop = getNextStops(result.next).find((row) => matches(row));
  return stop ? { goalId, stop } : null;
}

/** The stop a task's screen plays, when the learner can skip it; null for a task the goal doesn't have next. */
export function readStopSkip(matches: (stop: GoalStop) => boolean): Promise<ShownStop | null> {
  return readStop((stop) => stop.canSkip && matches(stop));
}

/** The open goal's stop that holds a block; null once no stop holds it. */
export function readBlockStop(blockId: string): Promise<ShownStop | null> {
  return readStop((stop) => stop.blockId === blockId);
}

export function readBlockSkip(blockId: string | null | undefined): Promise<ShownStop | null> {
  return blockId ? readStopSkip((stop) => stop.blockId === blockId) : Promise.resolve(null);
}
