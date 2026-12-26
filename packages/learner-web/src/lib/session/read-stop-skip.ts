import "server-only";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { type TaskSkip, getCloserSkip, getLessonSkip } from "@zoonk/core/stops/get-task-skip";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getNextStops } from "@zoonk/learn/session/set-stops";
import { getStudyTimeZone } from "../learner/learner-clock";

/** A stop of what the goal has next, as the requests that start and skip it name it. */
export type ShownStop = { goalId: string; stop: TaskSkip };

async function readInGoal(
  read: (goal: { goalId: string; timeZone?: string }) => Promise<TaskSkip | null | undefined>,
): Promise<ShownStop | null> {
  const goalId = await getActiveGoalId();
  const stop = goalId && (await read({ goalId, timeZone: await getStudyTimeZone() }));
  return stop ? { goalId, stop } : null;
}

function readStop(matches: (stop: GoalStop) => boolean): Promise<ShownStop | null> {
  return readInGoal(async (goal) => {
    const result = await getGoalNext(goal);
    return result.status === "ready" ? getNextStops(result.next).find((row) => matches(row)) : null;
  });
}

export function readLessonSkip(lessonId: string): Promise<ShownStop | null> {
  return readInGoal((goal) => getLessonSkip({ ...goal, lessonId }));
}

export function readChallengeSkip(planItemId: string): Promise<ShownStop | null> {
  return readInGoal((goal) => getCloserSkip({ ...goal, planItemId }));
}

/** The open goal's stop that holds a block; null once no stop holds it. */
export function readBlockStop(blockId: string): Promise<ShownStop | null> {
  return readStop((stop) => stop.blockId === blockId);
}

export function readBlockSkip(blockId: string | null | undefined): Promise<ShownStop | null> {
  return blockId
    ? readStop((stop) => stop.canSkip && stop.blockId === blockId)
    : Promise.resolve(null);
}
