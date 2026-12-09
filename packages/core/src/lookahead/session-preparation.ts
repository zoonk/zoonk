import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { findGoalFor, findOwnedGoal, getAnswerTimeZone } from "../learner/_utils/owned-goal";
import {
  canRedraftLesson,
  type getLessonGenerationStates,
} from "../library/generation/lesson-generation-state";
import { getGoalFieldInput } from "../library/items/item-field";
import { loadExampleLineContext } from "../library/variants/_utils/example-line-context";
import { parsePlanSettings } from "../plans/planner/plan-state";

export type GoalPreparationAccess =
  | { goalId: string; status: "guest" | "ready"; timeZone: string; userId: string }
  | { status: "notFound" }
  | { status: "unauthorized" };

export type SessionPreparation = {
  standInSkillIds: string[];
  forExam: boolean;
  /** Generate these immediately; the learner is only minutes away. */
  lessonIds: string[];
  /** Later lessons use background generation at the flex tier. */
  laterLessonIds: string[];
  /** Includes written lessons and chapter challenges too. */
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
  const user = await prisma.user.findUnique({
    select: { isAnonymous: true },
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
  return {
    goalId: goal.id,
    status: (await isGuest(userId)) ? "guest" : "ready",
    timeZone: getAnswerTimeZone({ goal, timeZone: null }),
    userId,
  };
}

export async function getGoalPreparationAccess({
  goalId,
}: {
  goalId: string;
}): Promise<GoalPreparationAccess> {
  const owned = await findOwnedGoal(goalId);
  return owned.status === "ready" ? decideGoalAccess(owned) : owned;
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

  const plan = await prisma.plan.findUnique({
    select: { settings: true },
    where: { goalId: goal.id },
  });

  if (parsePlanSettings(plan?.settings).tools.length > 0) {
    return true;
  }

  return (await loadExampleLineContext({ userId })) !== null;
}
