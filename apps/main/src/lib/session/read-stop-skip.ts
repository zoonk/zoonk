import "server-only";
import { getStudyTimeZone } from "@/lib/learner/learner-clock";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getGoalNext } from "@zoonk/core/sets/get-goal-next";
import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { getSetRows } from "@zoonk/learn/session/set-stops";

/** A stop of the goal's open set, or the day's review, as the requests that start and skip it name it. */
export type ShownStop = { goalId: string; setId: string; stop: GoalStop };

async function readStop(matches: (stop: GoalStop) => boolean): Promise<ShownStop | null> {
  const goalId = await getActiveGoalId();
  const result = goalId ? await getGoalNext({ goalId, timeZone: await getStudyTimeZone() }) : null;

  if (!goalId || result?.status !== "ready" || result.next.status !== "set") {
    return null;
  }

  const { next } = result;
  const stop = getSetRows(next).find((row) => matches(row));
  return stop ? { goalId, setId: next.set.id, stop } : null;
}

/** The stop a task's screen plays, when the learner can skip it; null for a task outside the set. */
export function readStopSkip(matches: (stop: GoalStop) => boolean): Promise<ShownStop | null> {
  return readStop((stop) => stop.canSkip && matches(stop));
}

/** The stop of the open goal's set that holds a block; null once no stop holds it. */
export function readBlockStop(blockId: string): Promise<ShownStop | null> {
  return readStop((stop) => stop.blockId === blockId);
}

export function readBlockSkip(blockId: string | null | undefined): Promise<ShownStop | null> {
  return blockId ? readStopSkip((stop) => stop.blockId === blockId) : Promise.resolve(null);
}
