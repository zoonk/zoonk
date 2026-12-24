import "server-only";
import { type PeopleDb } from "../../access/company-db";

/** Whether nobody else owns the company, which always has an owner. */
export async function isLastOwner(db: PeopleDb, personId: string): Promise<boolean> {
  const others = await db.teamsPerson.count({
    where: { id: { not: personId }, leftOn: null, role: "owns", stays: { some: { toDay: null } } },
  });

  return others === 0;
}
