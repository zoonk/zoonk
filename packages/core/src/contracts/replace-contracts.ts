import "server-only";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { toMoments } from "./plan-days";

type Change = { staffId: string; timeZone: string; tx: TransactionClient };

/** The first day another contract has its place. One taken back before its first day never had it. */
async function findReplacedOn(tx: TransactionClient, subscriptionId: string) {
  const newer = await tx.query.organizationContracts.findMany({
    columns: { endsOn: true, startsOn: true },
    where: { replacesIds: { arrayContains: [subscriptionId] } },
  });

  const [first] = newer
    .filter(({ endsOn, startsOn }) => startsOn && endsOn && endsOn >= startsOn)
    .map(({ startsOn }) => startsOn && toIsoDay(startsOn))
    .filter((day) => day !== null)
    .toSorted((a, b) => a.localeCompare(b));

  return first ?? null;
}

/**
 * Works out again where a contract stops: the day before the first one that takes its place, or the last day that
 * was agreed. So taking the new one back gives the old one its days and its payments again. One that starts or
 * never starts because of it changes the ones it takes the place of too.
 */
async function moveLastDay(subscriptionId: string, change: Change): Promise<void> {
  const { staffId, timeZone, tx } = change;

  const contract = foundRow(
    await tx.query.organizationContracts.findFirst({
      columns: {
        agreedEndsOn: true,
        endedWhy: true,
        endsOn: true,
        id: true,
        replacesIds: true,
        startsOn: true,
      },
      where: { subscriptionId },
    }),
  );

  if (!contract.startsOn || !contract.endsOn) {
    return;
  }

  const startsOn = toIsoDay(contract.startsOn);
  const before = toIsoDay(contract.endsOn);
  const agreed = toIsoDay(contract.agreedEndsOn ?? contract.endsOn);
  const replacedOn = await findReplacedOn(tx, subscriptionId);

  // The day before its own first one is how a contract says it never started.
  const from = replacedOn && replacedOn > startsOn ? replacedOn : startsOn;
  const cut = replacedOn && addIsoDays({ day: from, days: -1 });
  const endsOn = cut && cut < agreed ? cut : agreed;

  if (endsOn === before) {
    return;
  }

  const isCut = endsOn !== agreed;
  const changedAt = isCut ? new Date() : null;

  await tx
    .update(tables.organizationContracts)
    .set({
      agreedEndsOn: isCut ? parseIsoDay(agreed) : null,
      endsOn: parseIsoDay(endsOn),
      // What our team said when it ended one stays.
      ...(contract.endedWhy === null && { endedAt: changedAt, endedById: isCut ? staffId : null }),
    })
    .where(eq(tables.organizationContracts.id, contract.id));

  await tx
    .update(tables.subscriptions)
    .set({
      periodEnd: toMoments({ endsOn, startsOn, timeZone }).endsAt,
      ...(contract.endedWhy === null && { canceledAt: changedAt }),
    })
    .where(eq(tables.subscriptions.id, subscriptionId));

  if (before >= startsOn !== endsOn >= startsOn) {
    await moveLastDays(contract.replacesIds, change);
  }
}

export async function moveLastDays(
  subscriptionIds: readonly string[],
  change: Change,
): Promise<void> {
  for (const id of subscriptionIds) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await moveLastDay(id, change);
  }
}
