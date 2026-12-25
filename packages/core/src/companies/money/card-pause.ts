import { type BrandPeriod, type TransactionClient, eq, tables } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { inTurn } from "../../_utils/in-turn";

/** `pauses` is written as moments, in turn: paused, resumed, paused. */
export type Pauses = Pick<BrandPeriod, "pauses">;

export function listPauses({ pauses }: Pauses): { from: Date; to: Date | null }[] {
  return pauses.flatMap((from, index) =>
    index % 2 === 0 ? [{ from, to: pauses[index + 1] ?? null }] : [],
  );
}

/**
 * Whether a card that failed closed the plan then. Access, the page, the bill and the messages all ask here, or
 * read the same moments: nobody pays for a day they couldn't get in.
 */
export const isPausedAt = (month: Pauses, now: Date): boolean =>
  listPauses(month).some(({ from, to }) => from <= now && (to === null || to > now));

/** When the one that isn't over began, or will begin. */
export const findOpenPause = (month: Pauses): Date | null =>
  listPauses(month).find(({ to }) => to === null)?.from ?? null;

/** What a read of a plan by card asks for: each of its months, to know when it was paused and where the next began. */
export const CARD_MONTHS = { columns: { pauses: true, startsAt: true } } as const;

type Card = { now: Date; startsAt: Date; status: string; subscriptionId: string };

async function readMonths(tx: TransactionClient, subscriptionId: string) {
  const months = await tx.query.brandPeriods.findMany({
    columns: { id: true, pauses: true, startsAt: true },
    where: { subscriptionId },
  });

  const open = months.flatMap(({ id, pauses }) => {
    const from = findOpenPause({ pauses });
    return from ? [{ from, id, pauses }] : [];
  });

  return { months, open: open[0] ?? null };
}

/**
 * Pauses that began and ended before anybody told us. One we heard of in time is known by the moments we heard it, so
 * it's any that crosses this one. A month whose bill is closed stays as it was asked.
 */
export async function addMissedPauses(
  tx: TransactionClient,
  {
    missed,
    subscriptionId,
  }: { missed: readonly { from: Date; to: Date }[]; subscriptionId: string },
): Promise<void> {
  const months = await tx.query.brandPeriods.findMany({
    columns: { closedAt: true, id: true, pauses: true, startsAt: true },
    orderBy: { startsAt: "desc" },
    where: { subscriptionId },
  });

  const known = months.flatMap((month) => listPauses(month));

  const found = missed
    .filter(({ from, to }) => !known.some((one) => one.from < to && (!one.to || one.to > from)))
    .map((pause) => ({ ...pause, month: months.find(({ startsAt }) => startsAt <= pause.from) }));

  await inTurn(
    months.filter(({ closedAt }) => !closedAt),
    async (month) => {
      const own = found.filter((pause) => pause.month === month);

      if (own.length > 0) {
        const pauses = [...month.pauses, ...own.flatMap(({ from, to }) => [from, to])];
        await write(tx, { id: month.id, pauses: pauses.toSorted((a, b) => Number(a) - Number(b)) });
      }
    },
  );
}

const write = (tx: TransactionClient, { id, pauses }: { id: string; pauses: Date[] }) =>
  tx.update(tables.brandPeriods).set({ pauses }).where(eq(tables.brandPeriods.id, id));

/**
 * Stripe says it isn't paid. The plan goes on for a week from the start of that month, or until now when we hear
 * later than that. Stripe giving up on the payment ends the week, and so does our team pausing the plan in Stripe. A
 * month it never paid before keeps it closed, so a new one gives no other week. Call it under the bill's lock.
 */
export async function pauseCard(
  tx: TransactionClient,
  { now, startsAt, status, subscriptionId }: Card,
): Promise<void> {
  const { months, open } = await readMonths(tx, subscriptionId);
  const isAtOnce = status === "unpaid" || status === "paused";

  if (open) {
    if (isAtOnce && open.from > now) {
      await write(tx, { id: open.id, pauses: [...open.pauses.slice(0, -1), now] });
    }

    return;
  }

  const month = months.find((one) => one.startsAt.getTime() === startsAt.getTime());

  if (month) {
    const from = isAtOnce ? now : latest(new Date(startsAt.getTime() + MS_PER_WEEK), now);
    await write(tx, { id: month.id, pauses: [...month.pauses, from] });
  }
}

/** Stripe says it's paid: before it closed, as if it never failed, or it opens now. */
export async function resumeCard(
  tx: TransactionClient,
  { now, subscriptionId }: Pick<Card, "now" | "subscriptionId">,
): Promise<void> {
  const { open } = await readMonths(tx, subscriptionId);

  if (open) {
    const pauses = open.from > now ? open.pauses.slice(0, -1) : [...open.pauses, now];
    await write(tx, { id: open.id, pauses });
  }
}
