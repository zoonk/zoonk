import { type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { MS_PER_WEEK } from "@zoonk/utils/date";

export type Pause = Pick<BrandPeriod, "pausedAt" | "resumedAt">;

/**
 * Whether a card that failed closed the plan then. Access, the page, the bill and the messages all ask here, or
 * read the same two moments: nobody pays for a day they couldn't get in.
 */
export function isPausedAt({ pausedAt, resumedAt }: Pause, now: Date): boolean {
  return pausedAt !== null && pausedAt <= now && (resumedAt === null || resumedAt > now);
}

/** What a read of a plan by card asks for, to answer `isPausedAt` for each of its months. */
export const PAUSES = {
  select: { pausedAt: true, resumedAt: true },
  where: { pausedAt: { not: null } },
} as const;

type Card = { now: Date; startsAt: Date; status: string; subscriptionId: string };

/**
 * Stripe says it isn't paid. The plan goes on for a week from the start of that month, or until now when we hear
 * later than that. Stripe giving up on the payment ends the week. A month it never paid before keeps it closed,
 * so a new one gives no other week.
 */
export async function pauseCard(
  tx: TransactionClient,
  { now, startsAt, status, subscriptionId }: Card,
): Promise<void> {
  const unresumed = { pausedAt: { not: null }, resumedAt: null, subscriptionId } as const;

  if ((await tx.brandPeriod.count({ where: unresumed })) === 0) {
    const week = new Date(startsAt.getTime() + MS_PER_WEEK);

    await tx.brandPeriod.updateMany({
      data: { pausedAt: latest(week, now), resumedAt: null },
      where: { startsAt, subscriptionId },
    });
  }

  if (status === "unpaid") {
    await tx.brandPeriod.updateMany({
      data: { pausedAt: now },
      where: { ...unresumed, pausedAt: { gt: now } },
    });
  }
}

/** Stripe says it's paid: before it closed, as if it never failed, or it opens now. True when it was closed. */
export async function resumeCard(
  tx: TransactionClient,
  { now, subscriptionId }: Pick<Card, "now" | "subscriptionId">,
): Promise<boolean> {
  await tx.brandPeriod.updateMany({
    data: { pausedAt: null },
    where: { pausedAt: { gt: now }, resumedAt: null, subscriptionId },
  });

  const { count } = await tx.brandPeriod.updateMany({
    data: { resumedAt: now },
    where: { pausedAt: { not: null }, resumedAt: null, subscriptionId },
  });

  return count > 0;
}

/** The month it was paid in, when it failed in an earlier one: its first days were closed too. */
export async function openLateMonth(
  tx: TransactionClient,
  { now, startsAt, subscriptionId }: Omit<Card, "status">,
): Promise<void> {
  await tx.brandPeriod.updateMany({
    data: { pausedAt: startsAt, resumedAt: now },
    where: { pausedAt: null, startsAt, subscriptionId },
  });
}
