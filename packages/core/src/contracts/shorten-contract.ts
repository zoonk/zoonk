import "server-only";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";

/** The first moment of a day and the first after another, by the customer's own clock. */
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
    endsAt: getStartOfLocalDay({ localDate: parseIsoDay(after), timeZone }),
    startsAt: getStartOfLocalDay({ localDate: parseIsoDay(startsOn), timeZone }),
  };
}

/**
 * Its new last day, or with `why` the agreed one when our team says it ends there. One that hadn't started never
 * does. Payments due after it that nobody made are gone, and what was already owed stays. False when it can't
 * end then.
 */
export async function shortenContract({
  lastDay,
  staffId,
  subscriptionId,
  timeZone,
  tx,
  why,
}: {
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

  const startsOn = contract.startsOn?.toISOString().slice(0, "YYYY-MM-DD".length) ?? lastDay;
  const neverStarts = addIsoDays({ day: startsOn, days: -1 });
  const endsOn = lastDay < neverStarts ? neverStarts : lastDay;

  const count =
    (
      await tx
        .update(tables.organizationContracts)
        .set({
          endedAt: new Date(),
          endedById: staffId,
          endedWhy: why,
          endsOn: parseIsoDay(endsOn),
        })
        .where(
          matching.organizationContracts({
            OR: [
              { endsOn: { gt: parseIsoDay(endsOn) } },
              ...(why
                ? [{ endedWhy: { isNull: true as const }, endsOn: { eq: parseIsoDay(endsOn) } }]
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
      .set({ canceledAt: new Date(), periodEnd: toMoments({ endsOn, startsOn, timeZone }).endsAt })
      .where(eq(tables.subscriptions.id, subscriptionId))
      .returning({ id: tables.subscriptions.id }),
  );

  await tx
    .delete(tables.contractPayments)
    .where(
      matching.contractPayments({
        contractId: contract.id,
        dueOn: { gt: parseIsoDay(endsOn) },
        paidOn: { isNull: true },
      }),
    );

  return true;
}
