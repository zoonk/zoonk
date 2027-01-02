import { asc } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";

/** As many as one press lets in. */
export const MOST_WAITING = 100;

/** Whoever asked to come in and has no yes yet, oldest first. */
export async function findWaitingPeople(db: PeopleDb) {
  const waiting = await db.query.teamsPeople.findMany({
    limit: MOST_WAITING,
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { approvedAt: { isNull: true }, leftOn: { isNull: true } },
    with: {
      groups: {
        limit: 1,
        orderBy: (row) => [asc(row.groupId), asc(row.personId)],
        with: { group: { columns: { name: true } } },
      },
    },
  });

  return waiting.map(({ createdAt, email, groups, id, name }) => ({
    askedAt: createdAt,
    email,
    group: groups[0]?.group.name ?? null,
    id,
    name,
  }));
}
