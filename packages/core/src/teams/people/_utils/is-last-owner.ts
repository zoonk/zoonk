import "server-only";
import { type PeopleDb } from "../../access/company-db";

export async function isLastOwner(db: PeopleDb, personId: string): Promise<boolean> {
  const others = await db.teamsPerson.count({
    where: { id: { not: personId }, leftOn: null, role: "owns", stays: { some: { toDay: null } } },
  });

  return others === 0;
}
