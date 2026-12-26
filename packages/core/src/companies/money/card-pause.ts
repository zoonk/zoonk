import { type BrandPeriod, type TransactionClient, asc, eq, tables } from "@zoonk/db";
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

type Pause = { from: Date; to: Date | null };

const isBefore = (a: Date | null, b: Date) => a !== null && a < b;

/** One pause for all that cross each other: nobody could get in from the first until the last. */
function join(pauses: readonly Pause[]): Pause[] {
  const joined: Pause[] = [];

  for (const pause of pauses.toSorted((a, b) => Number(a.from) - Number(b.from))) {
    const last = joined.at(-1);

    if (last && !isBefore(last.to, pause.from)) {
      last.to &&= pause.to && latest(last.to, pause.to);
    } else {
      joined.push({ ...pause });
    }
  }

  return joined;
}

/**
 * What Stripe says of each time our team paused it, for what we heard late or never did: a pause is from the moment it
 * began, and until we heard that it was over, since nobody could get in before that. A month whose bill is closed
 * stays as it was asked, and one that failed keeps the end of its week while that's still to come.
 */
export async function addStripePauses(
  tx: TransactionClient,
  { now, pauses, subscriptionId }: { now: Date; pauses: readonly Pause[]; subscriptionId: string },
): Promise<void> {
  if (pauses.length === 0) {
    return;
  }

  const months = await tx.query.brandPeriods.findMany({
    columns: { closedAt: true, id: true, pauses: true, startsAt: true },
    orderBy: (row) => [asc(row.startsAt), asc(row.id)],
    where: { subscriptionId },
  });

  const known = months.flatMap((month) => listPauses(month));
  const isAhead = ({ from }: Pause) => from > now;
  const joined = join([...known.filter((pause) => !isAhead(pause)), ...pauses]);
  const all = [...joined, ...known.filter((pause) => isAhead(pause))];

  // Stripe begins no month while it's paused, so each is in the one it began in.
  await inTurn(months.entries(), async ([index, { closedAt, id, startsAt }]) => {
    const next = months[index + 1]?.startsAt ?? null;
    const own = all.filter(({ from }) => from >= startsAt && (!next || from < next));

    if (!closedAt) {
      await write(tx, { id, pauses: own.flatMap(({ from, to }) => (to ? [from, to] : [from])) });
    }
  });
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
