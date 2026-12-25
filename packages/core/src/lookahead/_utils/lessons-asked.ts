import { type TransactionClient, eq, matching, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";

const LESSONS_ASK_LIFETIME_MINUTES = 15;

/** Saves when the plan's lessons were asked for; null without a plan. */
export async function markLessonsAsked(
  db: TransactionClient,
  { goalId, now }: { goalId: string; now: Date },
): Promise<number | null> {
  const { rowCount } = await db
    .update(tables.plans)
    .set({ lessonsAskedAt: now })
    .where(eq(tables.plans.goalId, goalId));

  const count = rowCount ?? 0;

  return count > 0 ? now.getTime() : null;
}

/**
 * The plan's ask for its lessons, saved now unless one is still being worked on, so two taps of
 * "Get lessons" share one ask and the one preparation it starts. An ask nobody is writing for any
 * more is replaced. Null without a plan.
 */
export async function reuseLessonsAsk(
  db: TransactionClient,
  { goalId, now }: { goalId: string; now: Date },
): Promise<number | null> {
  await db
    .update(tables.plans)
    .set({ lessonsAskedAt: now })
    .where(
      matching.plans({
        OR: [
          { lessonsAskedAt: { isNull: true } },
          { lessonsAskedAt: { lte: getOutlineStaleBefore(now) } },
        ],
        goalId,
      }),
    );

  const plan = await db.query.plans.findFirst({
    columns: { lessonsAskedAt: true },
    where: { goalId },
  });

  return plan?.lessonsAskedAt?.getTime() ?? null;
}

export function getOutlineStaleBefore(now: Date): Date {
  return new Date(now.getTime() - LESSONS_ASK_LIFETIME_MINUTES * MS_PER_MINUTE);
}
