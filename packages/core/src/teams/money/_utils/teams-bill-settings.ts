import "server-only";
import { type BrandPeriod, type TeamsStay, type TransactionClient, sql, tables } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { matching } from "../../access/matching";
import { type Changes } from "../../access/open-door";
import { everyCompanyDb, systemDb } from "../../access/system-db";
import { findOwners, findWhoCanAct } from "../../people/_utils/owners";

/** Nothing else of the company, and nobody in it. */
export function listTeamsBillSettings(db: TransactionClient, organizationIds: readonly string[]) {
  return everyCompanyDb(db).query.teamsCompanies.findMany({
    columns: {
      address: true,
      aiCeilingEndedAt: true,
      aiLimitMicros: true,
      callsOn: true,
      chatsOn: true,
      closedAt: true,
      closings: true,
      country: true,
      currency: true,
      helpOn: true,
      organizationId: true,
      timeZone: true,
    },
    where: { organizationId: { in: [...organizationIds] } },
  });
}

export async function fixTeamsCurrency(
  tx: TransactionClient,
  { currency, organizationId }: { currency: string; organizationId: string },
): Promise<void> {
  await systemDb(tx, organizationId)
    .update(tables.teamsCompanies)
    .set({ currency })
    .where(matching.teamsCompanies({ currency: { isNull: true } }));
}

/** The moment it closes, or opens again: only where `closedAt` says that it changes. */
export const addClosing = (now: Date) =>
  sql`array_append(${tables.teamsCompanies.closings}, ${now.toISOString()}::timestamp(3))`;

/** Opens a closed company again. What it had when it closed stays over. */
export async function openClosed(db: Changes<"teamsCompanies">, now: Date): Promise<void> {
  await db
    .update(tables.teamsCompanies)
    .set({ closedAt: null, closings: addClosing(now) })
    .where(matching.teamsCompanies({ closedAt: { isNotNull: true } }));
}

/** A moment is never further than this from the start of its own day, wherever the company is. */
const DAYS_AWAY = 2;

export type MonthStay = Pick<
  TeamsStay,
  "createdAt" | "fromDay" | "organizationId" | "personId" | "toDay"
>;

/** Nothing of who they are but a plain id, and at least everybody there on a day of these months, wherever the company is. */
export async function listStays(
  tx: TransactionClient,
  periods: readonly Pick<BrandPeriod, "endsAt" | "organizationId" | "startsAt">[],
): Promise<MonthStay[]> {
  if (periods.length === 0) {
    return [];
  }

  const start = earliest(...periods.map(({ startsAt }) => startsAt));
  const end = latest(...periods.map(({ endsAt }) => endsAt));

  const organizationId = { in: periods.map((period) => period.organizationId) };

  const [stays, stillHere] = await Promise.all([
    everyCompanyDb(tx).query.teamsStays.findMany({
      columns: {
        createdAt: true,
        fromDay: true,
        organizationId: true,
        personId: true,
        toDay: true,
      },
      where: {
        OR: [{ toDay: { isNull: true } }, { toDay: { gte: addDays(start, -DAYS_AWAY) } }],
        fromDay: { lt: addDays(end, DAYS_AWAY) },
        organizationId,
      },
      with: { person: { columns: { leavesOn: true } } },
    }),
    everyCompanyDb(tx).query.teamsPeople.findMany({
      columns: { id: true },
      where: { leavesOn: { isNotNull: true }, leftOn: { isNull: true }, organizationId },
    }),
  ]);

  const isHere = new Set(stillHere.map(({ id }) => id));

  // Whoever's last day passed was there until then, before our job ends their stay too.
  return stays.map(({ person, personId, toDay, ...stay }) => ({
    ...stay,
    personId,
    toDay: toDay ?? (isHere.has(personId) ? null : person.leavesOn),
  }));
}

export async function listOwnerIds(
  tx: TransactionClient,
  organizationId: string,
): Promise<string[]> {
  return (await findOwners(tx, [organizationId])).map(({ id }) => id);
}

export async function listRunnerIds(
  tx: TransactionClient,
  organizationId: string,
): Promise<string[]> {
  const people = await findWhoCanAct(tx, {
    organizationIds: [organizationId],
    roles: ["owns", "runs"],
  });

  return people.map(({ id }) => id);
}

export function countPeople(tx: TransactionClient, organizationId: string): Promise<number> {
  return systemDb(tx, organizationId).countThere();
}

export function countWaitingForPlan(
  tx: TransactionClient,
  organizationId: string,
): Promise<number> {
  return systemDb(tx, organizationId).$count(
    tables.teamsPeople,
    matching.teamsPeople({
      NOT: { stays: { toDay: { isNull: true } } },
      approvedAt: { isNotNull: true },
      leftOn: { isNull: true },
    }),
  );
}

export async function findOwnerName(
  tx: TransactionClient,
  organizationId: string,
): Promise<string | null> {
  const [owner] = await findOwners(tx, [organizationId]);
  return owner?.name ?? null;
}
