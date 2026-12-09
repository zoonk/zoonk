import { type TransactionClient } from "@zoonk/db";

/** Saves when the plan's lessons were asked for; null without a plan. */
export async function markLessonsAsked(
  db: Pick<TransactionClient, "plan">,
  { goalId, now }: { goalId: string; now: Date },
): Promise<number | null> {
  const { count } = await db.plan.updateMany({ data: { lessonsAskedAt: now }, where: { goalId } });

  return count > 0 ? now.getTime() : null;
}
