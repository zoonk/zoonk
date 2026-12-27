import "server-only";
import { db } from "@zoonk/db";
import { readGoalPathContext, readStudyZone } from "../learner/facts/goal-next";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { isCloser } from "../plans/path/path-item";
import { getCloserKey } from "../plans/path/path-stages";
import { findCurrentBlock } from "./_utils/current-block";
import { type PathFacts } from "./_utils/path-facts";
import { loadReturningLesson } from "./_utils/returning-lesson";
import { canSkipCloser, canSkipLesson, getShownBlock } from "./_utils/shown-block";
import { getCloserPlay } from "./_utils/stop-target";
import { type GoalStop } from "./goal-next-contract";

export type TaskSkip = Pick<GoalStop, "key" | "kind">;

type GoalInput = { goalId: string; timeZone?: string };

async function readActivePath({ goalId, timeZone }: GoalInput) {
  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready" || owned.goal.status !== "active") {
    return null;
  }

  const { userId } = owned;
  const zone = await readStudyZone(userId, goalId, timeZone);
  const context = await readGoalPathContext(userId, goalId, zone);

  return context && { ...context, userId };
}

function findShownBlock(facts: PathFacts) {
  const current = findCurrentBlock(facts);
  return current.kind === "lessons" ? getShownBlock({ block: current.block, facts }) : null;
}

/**
 * `getGoalNext`'s answer for one lesson the learner can skip, without building the rest. The planner
 * leaves a lesson that came back off the path, so the path answers first.
 */
export async function getLessonSkip({
  lessonId,
  ...input
}: GoalInput & { lessonId: string }): Promise<TaskSkip | null> {
  "use cache: private";

  const path = await readActivePath(input);

  if (!path) {
    return null;
  }

  const { facts } = path;

  const item = findShownBlock(facts)?.lessons.find(
    (row) => row.lessonId === lessonId && canSkipLesson({ item: row, items: facts.items }),
  );

  if (item) {
    return { key: item.key, kind: "lesson" };
  }

  const returning = await loadReturningLesson({ ...path, client: db });
  return returning?.lessonId === lessonId ? { key: returning.key, kind: "lesson" } : null;
}

export async function getCloserSkip({
  planItemId,
  ...input
}: GoalInput & { planItemId: string }): Promise<TaskSkip | null> {
  "use cache: private";

  const path = await readActivePath(input);
  const item = path && findShownBlock(path.facts)?.closer;

  if (!item || item.id !== planItemId || !isCloser(item) || !canSkipCloser(item)) {
    return null;
  }

  const { kind } = getCloserPlay({ ...path.facts, item });
  return { key: getCloserKey({ item, kind }).key, kind };
}
