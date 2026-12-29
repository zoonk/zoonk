import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { oweGoalLessons } from "../../../follow-ups/owe-goal-lessons";
import { refreshGoalPath } from "../../../plans/refresh-goal-path";

const STUDYING_DAYS = 30;

/** Someone back within a month finds their next lessons written; anyone else's wait for their visit. */
async function isStudying(goalId: string): Promise<boolean> {
  const since = new Date(Date.now() - STUDYING_DAYS * MS_PER_DAY);

  return (
    (await db.$count(
      tables.studySessionBlocks,
      matching.studySessionBlocks({ session: { goalId }, startedAt: { gte: since } }),
    )) > 0
  );
}

/** Lays the goal's path out again over its course's new chapters. Throws if another write wins. */
export async function relayPlan(goalId: string): Promise<void> {
  const goal = await db.query.goals.findFirst({ columns: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return;
  }

  const studying = await isStudying(goalId);

  await refreshGoalPath({
    ...(studying && {
      extraWrites: (tx) => oweGoalLessons({ db: tx, goalId, userId: goal.userId }),
    }),
    goalId,
    keepsOpenUndo: false,
    onConflict: "throw",
  });
}
