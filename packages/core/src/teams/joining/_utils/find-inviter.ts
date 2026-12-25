import { asc } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { type SystemDb } from "../../access/system-db";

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

  const person = await db.query.teamsPeople.findFirst({
    orderBy: (row) => [asc(row.role), asc(row.createdAt)],
    where: { id: { ne: invitedId }, leftOn: { isNull: true }, role: { in: ["runs", "owns"] } },
  });

  return person?.name ?? null;
}
