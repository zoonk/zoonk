import { matching, tables } from "@zoonk/db";
import "server-only";
import { type PeopleDb } from "../../access/company-db";

export async function isLastOwner(db: PeopleDb, personId: string): Promise<boolean> {
  const others = await db.$count(
    tables.teamsPeople,
    matching.teamsPeople({
      id: { ne: personId },
      leftOn: { isNull: true },
      role: "owns",
      stays: { toDay: { isNull: true } },
    }),
  );

  return others === 0;
}
