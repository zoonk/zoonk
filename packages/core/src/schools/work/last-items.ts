import "server-only";
import { desc } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

/** The official topics a class had last, by what was taught or, before anybody said so, by what was planned. */
export async function readLastItems({
  classSubjectId,
  day,
  db,
}: {
  classSubjectId: string;
  day: Date;
  db: SchoolsDb;
}): Promise<string[]> {
  const last = await db.query.classSessions.findFirst({
    columns: { itemIds: true, taughtItemIds: true },
    orderBy: (row) => [desc(row.day), desc(row.slot)],
    where: {
      OR: [{ itemIds: { ne: [] } }, { taughtItemIds: { ne: [] } }],
      classSubjectId,
      day: { lte: day },
      state: { ne: "skipped" },
    },
  });

  if (!last) {
    return [];
  }

  return last.taughtItemIds.length > 0 ? last.taughtItemIds : last.itemIds;
}
