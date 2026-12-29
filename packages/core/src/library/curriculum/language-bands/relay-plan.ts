import "server-only";
import { db } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { oweGoalLessons } from "../../../follow-ups/owe-goal-lessons";
import { refreshGoalPath } from "../../../plans/refresh-goal-path";

const STUDYING_DAYS = 30;

/**
 * The goals studied in the last month among these courses' learners. They find their next lessons
 * written when they're back; anyone else's are written once they come.
 */
export async function listStudiedGoals(
  where: { goalId: string } | { courseIds: readonly string[] },
): Promise<string[]> {
  const since = new Date(Date.now() - STUDYING_DAYS * MS_PER_DAY);

  const goals = await db.query.goals.findMany({
    columns: { id: true },
    where: {
      ...("goalId" in where
        ? { id: where.goalId }
        : { primaryCourseId: { in: [...where.courseIds] } }),
      kind: "language",
      status: "active",
      studySessions: { blocks: { startedAt: { gte: since } } },
    },
  });

  return goals.map((goal) => goal.id);
}

/** Lays the goal's path out again over its course's new chapters. Throws if another write wins. */
export async function relayPlan(goalId: string): Promise<void> {
  const goal = await db.query.goals.findFirst({ columns: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return;
  }

  const studied = await listStudiedGoals({ goalId });

  await refreshGoalPath({
    ...(studied.length > 0 && {
      extraWrites: (tx) => oweGoalLessons({ db: tx, goalId, userId: goal.userId }),
    }),
    goalId,
    keepsOpenUndo: false,
    onConflict: "throw",
  });
}
