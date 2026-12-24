import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { type SystemDb } from "../../access/system-db";

/** Whoever invited them by hand, or else whoever runs it. */
export async function findInviter(
  db: SystemDb,
  { about, invitedId }: { about: string; invitedId: string },
): Promise<string | null> {
  const byHand = isUuid(about)
    ? await db.teamsPerson.findFirst({ where: { id: about, leftOn: null } })
    : null;

  if (byHand) {
    return byHand.name;
  }

  const person = await db.teamsPerson.findFirst({
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    where: { id: { not: invitedId }, leftOn: null, role: { in: ["runs", "owns"] } },
  });

  return person?.name ?? null;
}
