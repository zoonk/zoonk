import "server-only";
import { and, or, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { inWaves } from "@zoonk/utils/waves";
import { oweAskedLessons } from "../../follow-ups/owe-asked-lessons";
import { PLAN_REFRESHES_AT_ONCE } from "../../plans/plan-refresh-waves";
import { refreshGoalPath } from "../../plans/refresh-goal-path";

export type WaitingGoalsReplan = { failedGoalIds: string[]; goalIds: string[] };

type WaitingGoalsQuery = { goalIds?: readonly string[]; skillIds: readonly string[] };

export async function listGoalsWaitingOnSkills({
  goalIds = [],
  skillIds,
}: WaitingGoalsQuery): Promise<string[]> {
  if (skillIds.length === 0 && goalIds.length === 0) {
    return [];
  }

  const goals = await prisma.orm.public.Goal.where((row) =>
    and(
      or(
        row.plan.some((plan) =>
          plan.items.some((item) =>
            and(item.lessonId.isNull(), item.skillId.in([...skillIds]), item.status.eq("todo")),
          ),
        ),
        row.id.in([...goalIds]),
      ),
      row.status.eq("active"),
    ),
  )
    .select("id")
    .all();

  const waiting = new Set(goals.map((goal) => goal.id));
  return [...new Set([...goalIds.filter((id) => waiting.has(id)), ...waiting])];
}

/**
 * Lessons a learner's ask waited on start being written as they come in, during onboarding too: a
 * path needs no answer to be complete. Throws if another plan write wins afterward.
 * Returns the ask this re-plan served, so a later workflow step can end it without ending a newer one.
 */
export async function replanWaitingGoal(goalId: string): Promise<number | null> {
  const plan = await prisma.orm.public.Plan.where({ goalId }).select("lessonsAskedAt").first();

  await refreshGoalPath({
    extraWrites: (tx) => oweAskedLessons({ db: tx, goalId }),
    goalId,
    keepsOpenUndo: true,
    onConflict: "throw",
  });

  return plan?.lessonsAskedAt?.getTime() ?? null;
}

export async function replanGoalsWaitingOnSkills(
  query: WaitingGoalsQuery,
): Promise<WaitingGoalsReplan> {
  const goalIds = await listGoalsWaitingOnSkills(query);

  const replanned = await inWaves(goalIds, PLAN_REFRESHES_AT_ONCE, async (goalId) => {
    const { error } = await safeAsync(() => replanWaitingGoal(goalId));
    return { goalId, reason: error };
  });

  const failed = replanned.filter(({ reason }) => reason);

  failed.forEach(({ goalId, reason }) => {
    logWarning(`Could not re-plan goal ${goalId} with the lessons it waited for.`, reason);
  });

  const failedGoalIds = failed.map(({ goalId }) => goalId);

  return { failedGoalIds, goalIds: goalIds.filter((goalId) => !failedGoalIds.includes(goalId)) };
}
