import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { everyCompanyDb } from "../access/system-db";

const LEARNED_DAYS = 30;

/** Its settings and how many people, never who. */
export function readCompanies(client: TransactionClient) {
  return everyCompanyDb(client).query.teamsCompanies.findMany({
    columns: {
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

/** Somebody with an account owns them. */
export function listOwnedCompanies(client: TransactionClient) {
  return everyCompanyDb(client).query.teamsPeople.findMany({
    columns: { organizationId: true },
    where: { leftOn: { isNull: true }, role: "owns", userId: { isNotNull: true } },
  });
}

type Counted = { count: number; organizationId: string };

export async function countTeams(
  now: Date,
): Promise<{
  learned: Map<string, number>;
  people: Map<string, number>;
  trainings: Map<string, number>;
}> {
  const since = new Date(now.getTime() - LEARNED_DAYS * MS_PER_DAY);

  const [people, learned, trainings] = await Promise.all([
    db
      .execute<Counted>(sql`
      SELECT organization_id AS "organizationId", count(*)::int AS count
      FROM teams_stays WHERE to_day IS NULL GROUP BY 1`)
      .then(({ rows }) => rows),
    db
      .execute<Counted>(sql`
      SELECT organization_id AS "organizationId", count(DISTINCT user_id)::int AS count
      FROM teams_own_parts WHERE last_seen_at >= ${since} GROUP BY 1`)
      .then(({ rows }) => rows),
    db
      .execute<Counted>(sql`
      SELECT organization_id AS "organizationId", count(*)::int AS count
      FROM teams_trainings GROUP BY 1`)
      .then(({ rows }) => rows),
  ]);

  const toMap = (rows: Counted[]) => new Map(rows.map((row) => [row.organizationId, row.count]));
  return { learned: toMap(learned), people: toMap(people), trainings: toMap(trainings) };
}

export async function findTeamsSigner(organizationId: string) {
  const company = await everyCompanyDb(db).query.teamsCompanies.findFirst({
    columns: { country: true, currency: true, timeZone: true },
    where: { organizationId },
  });

  return company
    ? {
        country: company.country,
        currency: company.currency,
        headId: organizationId,
        memberIds: [organizationId],
        timeZone: company.timeZone,
      }
    : null;
}
