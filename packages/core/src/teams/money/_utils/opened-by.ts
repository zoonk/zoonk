import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { everyCompanyDb } from "../../access/system-db";

/** The history's name for it, which `openCompany` writes with whoever opened it. */
const OPENED = "openCompany";

/** Kept on the organization a deleted company leaves, since its history goes with it. */
export function toOpenedMark(userId: string): string {
  return JSON.stringify({ openedById: userId });
}

function listOpenings(
  db: TransactionClient,
  { organizationIds, personIds }: { organizationIds: string[]; personIds?: string[] },
) {
  return everyCompanyDb(db).query.teamsHistories.findMany({
    columns: { organizationId: true, personId: true },
    orderBy: { createdAt: "asc" },
    where: {
      by: "person",
      organizationId: { in: [...organizationIds] },
      ...(personIds && { personId: { in: personIds } }),
      what: OPENED,
    },
  });
}

/**
 * The account that opened each company, whatever it does there now: handing companies over to a second account
 * would give each a ceiling of its own again. One our team opened, or whose account is gone, isn't there.
 */
export async function findOpeners(
  db: TransactionClient,
  organizationIds: string[],
): Promise<Map<string, string>> {
  const openings = await listOpenings(db, { organizationIds });

  const first = new Map(
    openings
      .toReversed()
      .map(({ organizationId, personId }) => [organizationId, personId] as const),
  );

  const personIds = [...first.values()].flatMap((id) => id ?? []);

  if (personIds.length === 0) {
    return new Map();
  }

  const people = await everyCompanyDb(db).query.teamsPeople.findMany({
    columns: { id: true, organizationId: true, userId: true },
    where: { id: { in: personIds } },
  });

  return new Map(
    people.flatMap(({ id, organizationId, userId }) =>
      userId && first.get(organizationId) === id ? [[organizationId, userId] as const] : [],
    ),
  );
}

/** The ones they deleted since included. */
export async function listUnpaidOpened(
  db: TransactionClient,
  userIds: readonly string[],
): Promise<Map<string, string[]>> {
  if (userIds.length === 0) {
    return new Map();
  }

  const marks = new Map(userIds.map((userId) => [toOpenedMark(userId), userId]));

  const [people, deleted] = await Promise.all([
    everyCompanyDb(db).query.teamsPeople.findMany({
      columns: { id: true, organizationId: true, userId: true },
      where: { company: { aiCeilingEndedAt: { isNull: true } }, userId: { in: [...userIds] } },
    }),
    db.query.organizations.findMany({
      columns: { id: true, metadata: true },
      where: { kind: "teams", metadata: { in: [...marks.keys()] } },
    }),
  ]);

  const openings = await listOpenings(db, {
    organizationIds: people.map(({ organizationId }) => organizationId),
    personIds: people.map(({ id }) => id),
  });

  const accountOf = new Map(people.map(({ id, userId }) => [id, userId]));

  const opened = [
    ...openings.map(({ organizationId, personId }) => ({
      organizationId,
      userId: accountOf.get(personId ?? ""),
    })),
    ...deleted.map(({ id, metadata }) => ({
      organizationId: id,
      userId: marks.get(metadata ?? ""),
    })),
  ];

  return new Map(
    userIds.map((userId) => {
      const theirs = opened.filter((one) => one.userId === userId);
      return [userId, [...new Set(theirs.map(({ organizationId }) => organizationId))]] as const;
    }),
  );
}
