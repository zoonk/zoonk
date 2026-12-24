import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { everyCompanyDb } from "../../access/system-db";

/** The history's name for it, which `openCompany` writes with whoever opened it. */
const OPENED = "openCompany";

/** Kept on the organization a deleted company leaves, since its history goes with it. */
export function toOpenedMark(userId: string): string {
  return JSON.stringify({ openedById: userId });
}

/** The first line of each company's history that says who opened it, oldest first. */
function listOpenings(
  db: TransactionClient,
  { organizationIds, personIds }: { organizationIds: string[]; personIds?: string[] },
) {
  return everyCompanyDb(db).teamsHistory.findMany({
    orderBy: { createdAt: "asc" },
    select: { organizationId: true, personId: true },
    where: {
      by: "person",
      organizationId: { in: organizationIds },
      personId: personIds && { in: personIds },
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

  // Read backwards, so the oldest of each company is the one that stays.
  const first = new Map(
    openings
      .toReversed()
      .map(({ organizationId, personId }) => [organizationId, personId] as const),
  );

  const people = await everyCompanyDb(db).teamsPerson.findMany({
    select: { id: true, organizationId: true, userId: true },
    where: { id: { in: [...first.values()].flatMap((id) => id ?? []) } },
  });

  return new Map(
    people.flatMap(({ id, organizationId, userId }) =>
      userId && first.get(organizationId) === id ? [[organizationId, userId] as const] : [],
    ),
  );
}

/** Every company each account opened that never paid a bill, the ones they deleted since included. */
export async function listUnpaidOpened(
  db: TransactionClient,
  userIds: readonly string[],
): Promise<Map<string, string[]>> {
  const marks = new Map(userIds.map((userId) => [toOpenedMark(userId), userId]));

  const [people, deleted] = await Promise.all([
    everyCompanyDb(db).teamsPerson.findMany({
      select: { id: true, organizationId: true, userId: true },
      where: { company: { aiCeilingEndedAt: null }, userId: { in: [...userIds] } },
    }),
    db.organization.findMany({
      select: { id: true, metadata: true },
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
