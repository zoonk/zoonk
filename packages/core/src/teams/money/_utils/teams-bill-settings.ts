import "server-only";
import { type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { everyCompanyDb, systemDb } from "../../access/system-db";

/** What a bill needs of its company. Nothing else of it, and nobody in it. */
export function listTeamsBillSettings(db: TransactionClient, organizationIds: readonly string[]) {
  return everyCompanyDb(db).teamsCompany.findMany({
    select: {
      address: true,
      aiCeilingEndedAt: true,
      aiLimitMicros: true,
      callsOn: true,
      chatsOn: true,
      closedAt: true,
      country: true,
      currency: true,
      helpOn: true,
      organizationId: true,
    },
    where: { organizationId: { in: [...organizationIds] } },
  });
}

/** Its first plan fixes it, by card or by contract. */
export async function fixTeamsCurrency(
  tx: TransactionClient,
  { currency, organizationId }: { currency: string; organizationId: string },
): Promise<void> {
  await systemDb(tx, organizationId).teamsCompany.updateMany({
    data: { currency },
    where: { currency: null },
  });
}

export type MonthStay = { fromDay: Date; organizationId: string; toDay: Date | null };

/** The days people were at these months' companies, and nothing of who they are. `pickMonthStays` has each month's. */
export async function listStays(
  tx: TransactionClient,
  periods: readonly BrandPeriod[],
): Promise<MonthStay[]> {
  const starts = periods.map(({ startsAt }) => startsAt.getTime());
  const ends = periods.map(({ endsAt }) => endsAt.getTime());

  if (periods.length === 0) {
    return [];
  }

  return everyCompanyDb(tx).teamsStay.findMany({
    select: { fromDay: true, organizationId: true, toDay: true },
    where: {
      OR: [{ toDay: null }, { toDay: { gte: toUTCMidnight(new Date(Math.min(...starts))) } }],
      fromDay: { lt: new Date(Math.max(...ends)) },
      organizationId: { in: periods.map(({ organizationId }) => organizationId) },
    },
  });
}

export function pickMonthStays(
  stays: readonly MonthStay[],
  { endsAt, organizationId, startsAt }: BrandPeriod,
): MonthStay[] {
  const firstDay = toUTCMidnight(startsAt);

  return stays.filter(
    (stay) =>
      stay.organizationId === organizationId &&
      stay.fromDay < endsAt &&
      (stay.toDay === null || stay.toDay >= firstDay),
  );
}

async function listIdsByRole(
  tx: TransactionClient,
  { organizationId, roles }: { organizationId: string; roles: ("owns" | "runs")[] },
): Promise<string[]> {
  const people = await systemDb(tx, organizationId).teamsPerson.findMany({
    select: { id: true },
    where: { leftOn: null, role: { in: roles }, stays: { some: { toDay: null } } },
  });

  return people.map(({ id }) => id);
}

export function listOwnerIds(tx: TransactionClient, organizationId: string): Promise<string[]> {
  return listIdsByRole(tx, { organizationId, roles: ["owns"] });
}

/** Its owners too. */
export function listRunnerIds(tx: TransactionClient, organizationId: string): Promise<string[]> {
  return listIdsByRole(tx, { organizationId, roles: ["owns", "runs"] });
}

/** How many work there now. */
export function countPeople(tx: TransactionClient, organizationId: string): Promise<number> {
  return systemDb(tx, organizationId).teamsStay.count({ where: { toDay: null } });
}

/** Everybody on its list who only comes in once a plan is live. */
export function countWaitingForPlan(
  tx: TransactionClient,
  organizationId: string,
): Promise<number> {
  return systemDb(tx, organizationId).teamsPerson.count({
    where: { approvedAt: { not: null }, leftOn: null, stays: { none: { toDay: null } } },
  });
}

/** The first of its owners, by the day they came in. */
export async function findOwnerName(
  tx: TransactionClient,
  organizationId: string,
): Promise<string | null> {
  const owner = await systemDb(tx, organizationId).teamsPerson.findFirst({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { name: true },
    where: { leftOn: null, role: "owns", stays: { some: { toDay: null } } },
  });

  return owner?.name ?? null;
}
