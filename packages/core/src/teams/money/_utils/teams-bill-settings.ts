import "server-only";
import { type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { everyCompanyDb, systemDb } from "../../access/system-db";

/** Nothing else of the company, and nobody in it. */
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
      timeZone: true,
    },
    where: { organizationId: { in: [...organizationIds] } },
  });
}

export async function fixTeamsCurrency(
  tx: TransactionClient,
  { currency, organizationId }: { currency: string; organizationId: string },
): Promise<void> {
  await systemDb(tx, organizationId).teamsCompany.updateMany({
    data: { currency },
    where: { currency: null },
  });
}

/** A moment is never further than this from the start of its own day, wherever the company is. */
const DAYS_AWAY = 2;

export type MonthStay = { fromDay: Date; organizationId: string; toDay: Date | null };

/** Nothing of who they are, and at least everybody there on a day of these months, wherever the company is. */
export async function listStays(
  tx: TransactionClient,
  periods: readonly BrandPeriod[],
): Promise<MonthStay[]> {
  if (periods.length === 0) {
    return [];
  }

  const start = earliest(...periods.map(({ startsAt }) => startsAt));
  const end = latest(...periods.map(({ endsAt }) => endsAt));

  return everyCompanyDb(tx).teamsStay.findMany({
    select: { fromDay: true, organizationId: true, toDay: true },
    where: {
      OR: [{ toDay: null }, { toDay: { gte: addDays(start, -DAYS_AWAY) } }],
      fromDay: { lt: addDays(end, DAYS_AWAY) },
      organizationId: { in: periods.map(({ organizationId }) => organizationId) },
    },
  });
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

export function listRunnerIds(tx: TransactionClient, organizationId: string): Promise<string[]> {
  return listIdsByRole(tx, { organizationId, roles: ["owns", "runs"] });
}

export function countPeople(tx: TransactionClient, organizationId: string): Promise<number> {
  return systemDb(tx, organizationId).teamsStay.count({ where: { toDay: null } });
}

export function countWaitingForPlan(
  tx: TransactionClient,
  organizationId: string,
): Promise<number> {
  return systemDb(tx, organizationId).teamsPerson.count({
    where: { approvedAt: { not: null }, leftOn: null, stays: { none: { toDay: null } } },
  });
}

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
