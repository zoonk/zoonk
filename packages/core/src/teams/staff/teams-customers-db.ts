import "server-only";
import { type TransactionClient, prisma, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { everyCompanyDb } from "../access/system-db";

const LEARNED_DAYS = 30;

/** What our team sees of every company: its settings and how many people, never who. */
export function readCompanies(db: TransactionClient) {
  return everyCompanyDb(db).teamsCompany.findMany({
    select: {
      address: true,
      aiCeilingEndedAt: true,
      closedAt: true,
      color: true,
      country: true,
      createdAt: true,
      organizationId: true,
      size: true,
      timeZone: true,
    },
  });
}

type Counted = { count: number; organizationId: string };

/** How many work at each company now, and how many of them opened a lesson in the last 30 days. */
export async function countTeams(
  now: Date,
): Promise<{
  learned: Map<string, number>;
  people: Map<string, number>;
  trainings: Map<string, number>;
}> {
  const since = new Date(now.getTime() - LEARNED_DAYS * MS_PER_DAY);

  const [people, learned, trainings] = await Promise.all([
    prisma.$queryRaw<Counted[]>(sql`
      SELECT organization_id AS "organizationId", count(*)::int AS count
      FROM teams_stays WHERE to_day IS NULL GROUP BY 1`),
    prisma.$queryRaw<Counted[]>(sql`
      SELECT organization_id AS "organizationId", count(DISTINCT user_id)::int AS count
      FROM teams_own_parts WHERE last_seen_at >= ${since} GROUP BY 1`),
    prisma.$queryRaw<Counted[]>(sql`
      SELECT organization_id AS "organizationId", count(*)::int AS count
      FROM teams_trainings GROUP BY 1`),
  ]);

  const toMap = (rows: Counted[]) => new Map(rows.map((row) => [row.organizationId, row.count]));
  return { learned: toMap(learned), people: toMap(people), trainings: toMap(trainings) };
}

export async function findTeamsSigner(organizationId: string) {
  const company = await everyCompanyDb(prisma).teamsCompany.findFirst({
    select: { country: true, currency: true, timeZone: true },
    where: { organizationId },
  });

  return (
    company && {
      country: company.country,
      currency: company.currency,
      headId: organizationId,
      memberIds: [organizationId],
      timeZone: company.timeZone,
    }
  );
}
