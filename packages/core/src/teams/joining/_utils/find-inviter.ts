import { asc } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { type SystemDb } from "../../access/system-db";

/** Whoever pressed on the list somebody came with. */
async function findWhoAdded(db: SystemDb, invitedId: string): Promise<string | null> {
  const invited = await db.query.teamsPeople.findFirst({
    columns: { importId: true },
    where: { id: invitedId },
  });

  const added = invited?.importId
    ? await db.query.teamsHistories.findFirst({
        columns: { personId: true },
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { aboutId: invited.importId, what: "applyPeopleList" },
      })
    : null;

  const who = added?.personId
    ? await db.query.teamsPeople.findFirst({
        columns: { name: true },
        where: { id: added.personId, leftOn: { isNull: true } },
      })
    : null;

  return who?.name ?? null;
}

/** Null when nobody can say who it was. */
export async function findInviter(
  db: SystemDb,
  { about, invitedId }: { about: string; invitedId: string },
): Promise<string | null> {
  const byHand = isUuid(about)
    ? await db.query.teamsPeople.findFirst({ where: { id: about, leftOn: { isNull: true } } })
    : null;

  if (byHand) {
    return byHand.name;
  }

  const fromList = await findWhoAdded(db, invitedId);

  if (fromList) {
    return fromList;
  }

  const [first, ...others] = await db.query.teamsPeople.findMany({
    columns: { name: true },
    limit: 2,
    orderBy: { id: "asc" },
    where: { id: { ne: invitedId }, leftOn: { isNull: true }, role: { in: ["runs", "owns"] } },
  });

  // With two who could have, an email that names one of them may name the wrong one.
  return others.length === 0 ? (first?.name ?? null) : null;
}
