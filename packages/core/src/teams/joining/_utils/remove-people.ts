import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { matching } from "../../access/matching";
import { type SystemDb, systemDb } from "../../access/system-db";
import { readToday } from "../../people/_utils/read-today";
import { endStays } from "../../people/stays";
import { type Made, type Member } from "./list-contract";

type Company = { now: Date; organizationId: string };

export async function leaveTeams(db: SystemDb, joined: readonly Member[]): Promise<void> {
  await Promise.all(
    [...Map.groupBy(joined, ({ groupId }) => groupId)].map(([groupId, members]) =>
      db
        .delete(tables.teamsGroupPeople)
        .where(
          matching.teamsGroupPeople({
            groupId,
            personId: { in: members.map(({ personId }) => personId) },
          }),
        ),
    ),
  );
}

type Month = { startsAt: Date; subscriptionId: string };

/** The month its plan is in. */
async function findMonth(
  tx: TransactionClient,
  { now, organizationId }: Company,
): Promise<Month | null> {
  const plan = await findLivePlan(tx, { now, organizationId, product: "teams" });
  return plan && { startsAt: getPlanMonth(plan, now).startsAt, subscriptionId: plan.id };
}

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

/** They never were in the month that's going on, whether or not the one before it is on a bill by now. */
async function leaveMonth(
  db: SystemDb,
  { month, now, personIds }: { month: Month; now: Date; personIds: readonly string[] },
): Promise<void> {
  const { timeZone } = await readToday(db, now);
  const firstDay = getDateInTimeZone({ date: month.startsAt, timeZone });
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
  const month = await findMonth(tx, { now, organizationId });

  if (month) {
    await leaveMonth(db, { month, now, personIds });
  }

  const isOwed = await hasMonthToBill(tx, { month, organizationId });

  await db
    .delete(tables.teamsPeople)
    .where(
      matching.teamsPeople({ id: { in: personIds }, ...(isOwed && { NOT: { stays: true } }) }),
    );

  return {
    ...made,
    added: made.added.filter((id) => !gone.has(id)),
    joined: made.joined.filter(({ personId }) => !gone.has(personId)),
  };
}
