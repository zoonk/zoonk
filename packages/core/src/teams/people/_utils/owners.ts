import "server-only";
import { type Filter, type TeamsPerson, type TransactionClient, asc, sql } from "@zoonk/db";
import { everyCompanyDb } from "../../access/system-db";

/** Banned until a day comes back then, and banned for good never does. */
const COMES_BACK = {
  OR: [{ banned: { isNull: true } }, { banned: false }, { banExpires: { isNotNull: true } }],
} satisfies Filter<"users">;

type Asked = {
  /** Every company when left out. */
  organizationIds?: readonly string[];
  roles: readonly TeamsPerson["role"][];
  /** Instead of whoever is there: whoever said yes and waits for a place. */
  waits?: boolean;
};

/**
 * Whoever has one of these roles and can use it: let in, there now, and with an account, which has to exist since a
 * deletion leaves its id here for a moment. Accounts are read by their id alone, apart from the company's rows, so
 * nothing of a company ever reads somebody's.
 */
export async function findWhoCanAct(
  client: TransactionClient,
  { organizationIds, roles, waits = false }: Asked,
): Promise<(TeamsPerson & { stays: { fromDay: Date }[] })[]> {
  const people = await everyCompanyDb(client).query.teamsPeople.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      approvedAt: { isNotNull: true },
      leftOn: { isNull: true },
      role: { in: [...roles] },
      userId: { isNotNull: true },
      ...(waits
        ? { NOT: { stays: { toDay: { isNull: true } } } }
        : { stays: { toDay: { isNull: true } } }),
      ...(organizationIds && { organizationId: { in: [...organizationIds] } }),
    },
    with: { stays: { columns: { fromDay: true }, where: { toDay: { isNull: true } } } },
  });

  const accounts = await client.query.users.findMany({
    columns: { id: true },
    where: { ...COMES_BACK, id: { in: people.flatMap(({ userId }) => userId ?? []) } },
  });

  const known = new Set(accounts.map(({ id }) => id));
  return people.filter(({ userId }) => userId !== null && known.has(userId));
}

/**
 * Who owns a company now. The role alone doesn't say it: somebody invited to own it who hasn't come yet can't stop a
 * plan, and neither can an account that's gone. Everything that asks for an owner asks here.
 */
export const findOwners = (client: TransactionClient, organizationIds?: readonly string[]) =>
  findWhoCanAct(client, { organizationIds, roles: ["owns"] });

/**
 * Whether somebody goes on owning it without these: one with a last day ahead doesn't. Ask under the company's lock,
 * before one of them stops.
 */
export async function hasOtherOwner(
  tx: TransactionClient,
  { organizationId, personIds }: { organizationId: string; personIds: readonly string[] },
): Promise<boolean> {
  const owners = await findOwners(tx, [organizationId]);
  return owners.some(({ id, leavesOn }) => !leavesOn && !personIds.includes(id));
}

/**
 * Companies nobody owns. One our team opened waits for its first owner, who is the only one on its list until they
 * come, so it isn't among them.
 */
export async function listOwnerless(
  client: TransactionClient,
  organizationIds?: readonly string[],
) {
  const [companies, owners] = await Promise.all([
    everyCompanyDb(client).query.teamsCompanies.findMany({
      columns: { closedAt: true, organizationId: true },
      where: {
        people: {
          OR: [
            { role: { ne: "owns" } },
            { userId: { isNotNull: true } },
            { leftOn: { isNotNull: true } },
          ],
        },
        ...(organizationIds && { organizationId: { in: [...organizationIds] } }),
      },
    }),
    findOwners(client, organizationIds),
  ]);

  const owned = new Set(owners.map(({ organizationId }) => organizationId));
  return companies.filter(({ organizationId }) => !owned.has(organizationId));
}

/** People whose account was deleted, and nothing said so to their company yet. */
export async function listGone(
  client: TransactionClient,
  organizationId?: string,
): Promise<{ organizationId: string; userId: string }[]> {
  const { rows } = await client.execute<{ organizationId: string; userId: string }>(sql`
    SELECT DISTINCT organization_id AS "organizationId", user_id AS "userId"
    FROM teams_people p
    WHERE user_id IS NOT NULL
      ${organizationId ? sql`AND organization_id = ${organizationId}::uuid` : sql``}
      AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = p.user_id)`);

  return rows;
}
