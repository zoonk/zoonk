import "server-only";
import { type Goal, db } from "@zoonk/db";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { loadExampleLineContext } from "../library/example-lines/_utils/example-line-context";
import {
  canRedraftLesson,
  type getLessonGenerationStates,
} from "../library/generation/lesson-generation-state";
import { getGoalFieldInput } from "../library/items/item-field";
import { parsePlanGraph } from "../plans/path/plan-state";

export type GoalPreparationAccess =
  | { goalId: string; status: "guest" | "ready"; userId: string }
  | { status: "nothingToWrite" }
  | { status: "notFound" }
  | { status: "unauthorized" };

export type SessionPreparation = {
  standInSkillIds: string[];
  forExam: boolean;
  /** Generate these immediately; the learner is only minutes away. */
  lessonIds: string[];
  /** Later lessons use background generation at the flex tier. */
  laterLessonIds: string[];
  /** Includes written lessons too. */
  plannedLessonIds: string[];
  /** Write the personal layer only after the underlying shared lessons finish. */
  personalized: boolean;
};

export const NOTHING_TO_PREPARE: SessionPreparation = {
  forExam: false,
  laterLessonIds: [],
  lessonIds: [],
  personalized: false,
  plannedLessonIds: [],
  standInSkillIds: [],
};

async function isGuest(userId: string): Promise<boolean> {
  const user = await db.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  return user?.isAnonymous === true;
}

async function decideGoalAccess({
  goal,
  userId,
}: {
  goal: Goal;
  userId: string;
}): Promise<GoalPreparationAccess> {
  const plan = await db.query.plans.findFirst({
    columns: { graph: true },
    where: { goalId: goal.id },
  });

  // Code wrote an instrument's lessons, and its practices ask no question.
  if (parsePlanGraph(plan?.graph).courseOutline?.instrument) {
    return { status: "nothingToWrite" };
  }

  return { goalId: goal.id, status: (await isGuest(userId)) ? "guest" : "ready", userId };
}

/** Internal, for preparation runs: `userId` must come from the learner's own write. */
export async function getGoalPreparationAccessFor({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<GoalPreparationAccess> {
  const owned = await findGoalFor({ goalId, userId });
  return owned.status === "ready" ? decideGoalAccess(owned) : owned;
}

export function filterUnwritten({
  lessonIds,
  states,
}: {
  lessonIds: readonly string[];
  states: Awaited<ReturnType<typeof getLessonGenerationStates>>;
}): string[] {
  return lessonIds.filter((lessonId) => {
    const state = states.get(lessonId);
    return canRedraftLesson(state);
  });
}

export async function hasPersonalLayer({ goal, userId }: { goal: Goal; userId: string }) {
  if (getGoalFieldInput(goal.details)) {
    return true;
  }

  return (await loadExampleLineContext({ userId })) !== null;
}
