import { type TransactionClient, and, or } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";

const LESSONS_ASK_LIFETIME_MINUTES = 15;

/** Saves when the plan's lessons were asked for; null without a plan. */
export async function markLessonsAsked(
  db: Pick<TransactionClient, "orm">,
  { goalId, now }: { goalId: string; now: Date },
): Promise<number | null> {
  const count = await db.orm.public.Plan.where({ goalId }).updateAndCount({ lessonsAskedAt: now });

  return count > 0 ? now.getTime() : null;
}

/**
 * The plan's ask for its lessons, saved now unless one is still being worked on, so two taps of
 * "Get lessons" share one ask and the one preparation it starts. An ask nobody is writing for any
 * more is replaced. Null without a plan.
 */
export async function reuseLessonsAsk(
  db: Pick<TransactionClient, "orm">,
  { goalId, now }: { goalId: string; now: Date },
): Promise<number | null> {
  await db.orm.public.Plan.where((row) =>
    and(
      or(row.lessonsAskedAt.isNull(), row.lessonsAskedAt.lte(getOutlineStaleBefore(now))),
      row.goalId.eq(goalId),
    ),
  ).updateAndCount({ lessonsAskedAt: now });

  const plan = await db.orm.public.Plan.where({ goalId }).select("lessonsAskedAt").first();
  return plan?.lessonsAskedAt?.getTime() ?? null;
}

export function getOutlineStaleBefore(now: Date): Date {
  return new Date(now.getTime() - LESSONS_ASK_LIFETIME_MINUTES * MS_PER_MINUTE);
}
