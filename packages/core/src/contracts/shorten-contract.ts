import "server-only";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { endPayments } from "./contract-payments";

export function toDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function toMoments({
  endsOn,
  startsOn,
  timeZone,
}: {
  endsOn: string;
  startsOn: string;
  timeZone: string;
}): { endsAt: Date; startsAt: Date } {
  const after = addIsoDays({ day: endsOn, days: 1 });

  return {
    endsAt: getStartOfLocalDay({ localDate: toDay(after), timeZone }),
    startsAt: getStartOfLocalDay({ localDate: toDay(startsOn), timeZone }),
  };
}

/**
 * Its new last day. One that hadn't started never does, and one our team already ended stays as it was, or ends
 * earlier. Without `why` another contract takes its place, which ends it by starting: if that one is taken back
 * first, this one goes on. False when it can't end then.
 */
export async function shortenContract({
  goesOn = false,
  lastDay,
  staffId,
  subscriptionId,
  timeZone,
  tx,
  why,
}: {
  /** Its contracts run past the last day that was agreed, so one that did can end later than that. */
  goesOn?: boolean;
  lastDay: string;
  staffId: string;
  subscriptionId: string;
  timeZone: string;
  tx: TransactionClient;
  why: string | null;
}): Promise<boolean> {
  const contract = foundRow(
    await tx.query.organizationContracts.findFirst({
      columns: { id: true, startsOn: true },
      where: { startsOn: { isNotNull: true }, subscriptionId },
    }),
  );

  const startsOn = contract.startsOn ? toIsoDay(contract.startsOn) : lastDay;
  const neverStarts = addIsoDays({ day: startsOn, days: -1 });
  const endsOn = lastDay < neverStarts ? neverStarts : lastDay;
  const today = getIsoDay({ now: new Date(), timeZone });

  // Takes the contract's row, as billing does, so no month adds to a payment that's on its way out.
  const count =
    (
      await tx
        .update(tables.organizationContracts)
        .set({
          endedAt: new Date(),
          endedById: staffId,
          endsOn: toDay(endsOn),
          ...(why && { endedWhy: why }),
        })
        .where(
          matching.organizationContracts({
            OR: [
              { endsOn: { gt: toDay(endsOn) } },
              ...(why
                ? [{ endedWhy: { isNull: true as const }, endsOn: { eq: toDay(endsOn) } }]
                : []),
              ...(why && goesOn
                ? [{ endedWhy: { isNull: true as const }, endsOn: { lt: toDay(today) } }]
                : []),
            ],
            id: contract.id,
          }),
        )
    ).rowCount ?? 0;

  if (count === 0) {
    return false;
  }

  foundRow(
    await tx
      .update(tables.subscriptions)
      .set({
        periodEnd: toMoments({ endsOn, startsOn, timeZone }).endsAt,
        ...(why && { canceledAt: new Date() }),
      })
      .where(eq(tables.subscriptions.id, subscriptionId))
      .returning({ id: tables.subscriptions.id }),
  );

  await endPayments(tx, {
    contractId: contract.id,
    hasMonths: endsOn >= startsOn,
    lastDay: toDay(endsOn),
  });

  return true;
}
