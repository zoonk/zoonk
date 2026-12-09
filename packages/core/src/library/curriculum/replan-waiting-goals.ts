import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";
import { oweAskedLessons } from "../../follow-ups/owe-asked-lessons";
import { hasSavedPath } from "../../plans/path/compute-path";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { refreshGoalPlan } from "../../plans/refresh-goal-plan";

export type WaitingGoalsReplan = { failedGoalIds: string[]; goalIds: string[] };

type WaitingGoalsQuery = { goalIds?: readonly string[]; skillIds: readonly string[] };

export async function listGoalsWaitingOnSkills({
  goalIds = [],
  skillIds,
}: WaitingGoalsQuery): Promise<string[]> {
  if (skillIds.length === 0 && goalIds.length === 0) {
    return [];
  }

  const goals = await prisma.goal.findMany({
    select: { id: true },
    where: {
      OR: [
        {
          plan: {
            items: { some: { lessonId: null, skillId: { in: [...skillIds] }, status: "todo" } },
          },
        },
        { id: { in: [...goalIds] } },
      ],
      status: "active",
    },
  });

  const waiting = new Set(goals.map((goal) => goal.id));
  return [...new Set([...goalIds.filter((id) => waiting.has(id)), ...waiting])];
}

/**
 * Background refreshes yield during setup; the learner's next answer re-plans. Lessons a learner's
 * ask waited on start being written as they come in. Throws if another plan write wins afterward.
 * Returns the ask this re-plan served, so a later workflow step can end it without ending a newer one.
 */
export async function replanWaitingGoal(goalId: string): Promise<number | null> {
  const plan = await prisma.plan.findUnique({
    select: { inputsKey: true, lessonsAskedAt: true },
    where: { goalId },
  });

  if (plan && hasSavedPath(plan.inputsKey)) {
    await refreshGoalPath({
      extraWrites: (tx) => oweAskedLessons({ db: tx, goalId }),
      goalId,
      keepsOpenUndo: true,
      onConflict: "throw",
    });
  } else {
    await refreshGoalPlan({
      extraWrites: (tx) => oweAskedLessons({ db: tx, goalId }),
      goalId,
      keepsOpenUndo: true,
      onConflict: "throw",
      settleMissedDays: false,
      whenSetup: "skip",
    });
  }

  return plan?.lessonsAskedAt?.getTime() ?? null;
}

export async function replanGoalsWaitingOnSkills(
  query: WaitingGoalsQuery,
): Promise<WaitingGoalsReplan> {
  const goalIds = await listGoalsWaitingOnSkills(query);
  const failed: { goalId: string; reason: unknown }[] = [];

  for (const goalId of goalIds) {
    // oxlint-disable-next-line no-await-in-loop -- Re-planning owns a transaction; a popular band must not exhaust the pool.
    const { error } = await safeAsync(() => replanWaitingGoal(goalId));

    if (error) {
      failed.push({ goalId, reason: error });
    }
  }

  failed.forEach(({ goalId, reason }) => {
    logError(`Could not re-plan goal ${goalId} with the lessons it waited for.`, reason);
  });

  const failedGoalIds = failed.map(({ goalId }) => goalId);

  return { failedGoalIds, goalIds: goalIds.filter((goalId) => !failedGoalIds.includes(goalId)) };
}
