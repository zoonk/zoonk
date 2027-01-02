import "server-only";
import { type TransactionClient, db, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { matching } from "../access/matching";
import { everyCompanyDb } from "../access/system-db";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

const LEARNED_DAYS = 30;

/** Its settings and how many people, never who. Our own is nobody's customer. */
export async function readCompanies(client: TransactionClient) {
  return everyCompanyDb(client).query.teamsCompanies.findMany({
    columns: {
      address: true,
      aiCeilingEndedAt: true,
      closedAt: true,
      color: true,
      country: true,
      createdAt: true,
      currency: true,
      organizationId: true,
      timeZone: true,
    },
    where: { address: { ne: ZOONK_TEAMS_SLUG } },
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
    everyCompanyDb(db).$groups(
      tables.teamsPeople,
      { by: ["organizationId"] },
      matching.teamsPeople({ leftOn: { isNull: true }, stays: { toDay: { isNull: true } } }),
    ),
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
