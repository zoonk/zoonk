import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { matching } from "../../access/matching";
import { type SystemDb, systemDb } from "../../access/system-db";
import { NAMED_NOWHERE } from "../../people/_utils/named-nowhere";
import { endStays } from "../../people/stays";
import { type Month, findFreeDay, findMonthNow } from "./find-month-now";
import { leaveTeams } from "./leave-teams";
import { type Made } from "./list-contract";

type Company = { now: Date; organizationId: string };

/** One that's over and not billed yet: whoever was there is on it, so their record has to stay until then. */
async function hasMonthToBill(
  tx: TransactionClient,
  { month, organizationId }: { month: Month | null; organizationId: string },
): Promise<boolean> {
  const count = await tx.$count(
    tables.brandPeriods,
    matching.brandPeriods({
      billedAt: { isNull: true },
      organizationId,
      ...(month && {
        NOT: { startsAt: { eq: month.startsAt }, subscriptionId: month.subscriptionId },
      }),
    }),
  );

  return count > 0;
}

/** They never were in the month that's going on, nor on a plan still to come, whatever is on a bill by now. */
async function leaveMonth(
  db: SystemDb,
  { firstDay, personIds }: { firstDay: Date; personIds: readonly string[] },
): Promise<void> {
  const personId = { in: [...personIds] };

  await db
    .delete(tables.teamsStays)
    .where(matching.teamsStays({ fromDay: { gte: firstDay }, personId }));

  await db
    .update(tables.teamsStays)
    .set({ toDay: addDays(firstDay, -1) })
    .where(matching.teamsStays({ personId, toDay: { gte: firstDay } }));
}

/** Whoever came in keeps their record as somebody who left, and whoever never did leaves none. */
export async function removePeople(
  tx: TransactionClient,
  { lot, made, now, organizationId }: Company & { lot: readonly string[]; made: Made },
): Promise<Made> {
  const db = systemDb(tx, organizationId);
  const gone = new Set(lot);
  await endStays(tx, { now, organizationId, personIds: lot });

  await leaveTeams(
    db,
    made.joined.filter(({ personId }) => gone.has(personId)),
  );

  const kept = await db.query.teamsProofs.findMany({
    columns: { personId: true },
    where: { personId: { in: [...lot] } },
  });

  const proven = new Set(kept.map(({ personId }) => personId));

  const neverCame = await db.query.teamsPeople.findMany({
    columns: { id: true },
    where: { id: { in: [...lot] }, userId: { isNull: true }, works: false },
  });

  const personIds = neverCame.map(({ id }) => id).filter((id) => !proven.has(id));
  const month = await findMonthNow(tx, { now, organizationId });

  await leaveMonth(db, {
    firstDay: month?.firstDay ?? (await findFreeDay(tx, { now, organizationId })),
    personIds,
  });

  const isOwed = await hasMonthToBill(tx, { month, organizationId });

  await db
    .delete(tables.teamsPeople)
    .where(
      matching.teamsPeople({
        ...NAMED_NOWHERE,
        id: { in: personIds },
        ...(isOwed && { NOT: { stays: true } }),
      }),
    );

  return {
    ...made,
    added: made.added.filter((id) => !gone.has(id)),
    joined: made.joined.filter(({ personId }) => !gone.has(personId)),
  };
}
