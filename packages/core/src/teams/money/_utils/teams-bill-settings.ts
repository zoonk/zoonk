import "server-only";
import {
  type BrandPeriod,
  type Filter,
  type TransactionClient,
  asc,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { addDays, earliest, latest } from "@zoonk/utils/calendar-day";
import { type Changes } from "../../access/open-door";
import { everyCompanyDb, systemDb } from "../../access/system-db";
import { CAN_ACT, OWNS_NOW } from "../../people/_utils/owners";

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

  return everyCompanyDb(tx).query.teamsStays.findMany({
    columns: { fromDay: true, organizationId: true, toDay: true },
    where: {
      OR: [{ toDay: { isNull: true } }, { toDay: { gte: addDays(start, -DAYS_AWAY) } }],
      fromDay: { lt: addDays(end, DAYS_AWAY) },
      organizationId: { in: periods.map(({ organizationId }) => organizationId) },
    },
  });
}

async function listIds(
  tx: TransactionClient,
  { organizationId, where }: { organizationId: string; where: Filter<"teamsPeople"> },
): Promise<string[]> {
  const people = await systemDb(tx, organizationId).query.teamsPeople.findMany({
    columns: { id: true },
    where,
  });

  return people.map(({ id }) => id);
}

export function listOwnerIds(tx: TransactionClient, organizationId: string): Promise<string[]> {
  return listIds(tx, { organizationId, where: OWNS_NOW });
}

export function listRunnerIds(tx: TransactionClient, organizationId: string): Promise<string[]> {
  return listIds(tx, { organizationId, where: { ...CAN_ACT, role: { in: ["owns", "runs"] } } });
}

export function countPeople(tx: TransactionClient, organizationId: string): Promise<number> {
  return systemDb(tx, organizationId).$count(
    tables.teamsStays,
    matching.teamsStays({ toDay: { isNull: true } }),
  );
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
  const owner = await systemDb(tx, organizationId).query.teamsPeople.findFirst({
    columns: { name: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: OWNS_NOW,
  });

  return owner?.name ?? null;
}
