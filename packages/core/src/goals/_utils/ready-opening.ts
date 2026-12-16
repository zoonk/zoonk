import "server-only";
import { DbNull, type Goal, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { NOT_A_CAPSULE, lessonRunsWhere } from "../../lesson-player/_utils/lesson-runs";
import { getGoalStartLevel } from "../../library/curriculum/goal-course-level";
import { goalOpeningSkillSchema } from "../../library/curriculum/opening-graph";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { readCourseStart } from "../course-start-details";
import { type OpeningGoal, findOpening } from "../find-opening";

/** A first lesson the learner opened since the goal exists, which no later plan replaces. */
export async function isOpeningStarted(
  client: TransactionClient,
  { createdAt, openingLessonId, userId }: Pick<Goal, "createdAt" | "openingLessonId" | "userId">,
): Promise<boolean> {
  if (!openingLessonId) {
    return false;
  }

  const run = await client.learningEvent.findFirst({
    select: { id: true },
    where: {
      ...lessonRunsWhere({ lessonId: openingLessonId, userId }),
      ...NOT_A_CAPSULE,
      startedAt: { gte: createdAt },
    },
  });

  return run !== null;
}

/** What a goal saves as its first lesson while none is written for it: one it can start now, or none. */
export async function resolveReadyOpening(tx: TransactionClient, goal: OpeningGoal) {
  const found = await findOpening(goal, tx);

  return found?.ready
    ? { openingLessonId: found.lesson.id, openingSkill: found.skill }
    : { openingLessonId: null, openingSkill: DbNull };
}

/**
 * Runs in the learner write that changed what the goal starts with, such as their level. A first
 * lesson they started stays, and once the plan exists, saving its path settles the first lesson.
 */
export async function refreshReadyOpening(tx: TransactionClient, goalId: string): Promise<void> {
  const goal = await tx.goal.findUniqueOrThrow({
    include: {
      goalSources: { select: { sourceId: true }, take: 1, where: { origin: "upload" } },
      plan: { select: { graph: true } },
    },
    where: { id: goalId },
  });

  if (
    parsePlanGraph(goal.plan?.graph).skills.length > 0 ||
    goal.planRevealedAt ||
    (await isOpeningStarted(tx, goal))
  ) {
    return;
  }

  const next = await resolveReadyOpening(tx, { ...goal, hasMaterial: goal.goalSources.length > 0 });

  if (next.openingLessonId === goal.openingLessonId) {
    return;
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const saved = goalOpeningSkillSchema.safeParse(goal.openingSkill).data;

  const fits =
    readCourseStart(details)?.chapterId ||
    saved?.skill.level === getGoalStartLevel({ details, kind: goal.kind });

  if (next.openingLessonId || !fits) {
    await tx.goal.update({ data: next, where: { id: goalId } });
  }
}
