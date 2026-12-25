import "server-only";
import { type BrandPeriod, type TransactionClient, asc, matching, tables } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { everyCompanyDb, systemDb } from "../../access/system-db";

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
      country: true,
      currency: true,
      helpOn: true,
      organizationId: true,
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

export type MonthStay = { fromDay: Date; organizationId: string; toDay: Date | null };

/** Nothing of who they are. `pickMonthStays` has each month's. */
export async function listStays(
  tx: TransactionClient,
  periods: readonly BrandPeriod[],
): Promise<MonthStay[]> {
  const starts = periods.map(({ startsAt }) => startsAt.getTime());
  const ends = periods.map(({ endsAt }) => endsAt.getTime());

  if (periods.length === 0) {
    return [];
  }

  return everyCompanyDb(tx).query.teamsStays.findMany({
    columns: { fromDay: true, organizationId: true, toDay: true },
    where: {
      OR: [
        { toDay: { isNull: true } },
        { toDay: { gte: toUTCMidnight(new Date(Math.min(...starts))) } },
      ],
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
  const people = await systemDb(tx, organizationId).query.teamsPeople.findMany({
    columns: { id: true },
    where: {
      leftOn: { isNull: true },
      role: { in: [...roles] },
      stays: { toDay: { isNull: true } },
    },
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
    where: { leftOn: { isNull: true }, role: "owns", stays: { toDay: { isNull: true } } },
  });

  return owner?.name ?? null;
}
