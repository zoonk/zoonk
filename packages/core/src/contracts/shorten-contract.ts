import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";

export function toDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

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
    endsAt: getStartOfLocalDay({ localDate: toDay(after), timeZone }),
    startsAt: getStartOfLocalDay({ localDate: toDay(startsOn), timeZone }),
  };
}

/**
 * Makes a plan's last day an earlier one, or says it already was. One that hadn't started never does.
 * Payments due after it that nobody made are gone, and what was already owed stays.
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
  const contract = await tx.organizationContract.findUniqueOrThrow({
    select: { id: true, startsOn: true },
    where: { startsOn: { not: null }, subscriptionId },
  });

  const startsOn = contract.startsOn?.toISOString().slice(0, "YYYY-MM-DD".length) ?? lastDay;
  const neverStarts = addIsoDays({ day: startsOn, days: -1 });
  const endsOn = lastDay < neverStarts ? neverStarts : lastDay;

  const { count } = await tx.organizationContract.updateMany({
    data: { endedAt: new Date(), endedById: staffId, endedWhy: why, endsOn: toDay(endsOn) },
    where: { endsOn: { gt: toDay(endsOn) }, id: contract.id },
  });

  if (count === 0) {
    return false;
  }

  await Promise.all([
    tx.subscription.update({
      data: { canceledAt: new Date(), periodEnd: toMoments({ endsOn, startsOn, timeZone }).endsAt },
      where: { id: subscriptionId },
    }),
    tx.contractPayment.deleteMany({
      where: { contractId: contract.id, dueOn: { gt: toDay(endsOn) }, paidOn: null },
    }),
  ]);

  return true;
}
