import { type PeopleDb } from "../../access/company-db";
import { notThere } from "../../access/teams-answer";
import { findEveryRow } from "./every-row";

/** Whoever left, with every row they had. Not found while they work there, by whichever row that is. */
export async function findWhoLeft(db: PeopleDb, personId: string) {
  const ids = await findEveryRow(db, [personId]);

  const [person, here] = await Promise.all([
    db.query.teamsPeople.findFirst({ where: { approvedAt: { isNotNull: true }, id: personId } }),
    db.query.teamsPeople.findMany({
      columns: { id: true },
      where: { id: { in: ids }, leftOn: { isNull: true } },
    }),
  ]);

  const leftOn = person?.leftOn ?? person?.leavesOn;
  return person && leftOn && here.length === 0 ? { ids, leftOn, person } : notThere();
}
