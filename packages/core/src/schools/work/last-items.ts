import "server-only";
import { desc } from "@zoonk/db";
import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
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

/** Longer than a week without a class, and it isn't what was just taught anymore. */
const JUST_TAUGHT_DAYS = 7;

/** The official topics of the last class that finished what it was about. Empty when that was over a week ago. */
export async function readJustTaught({
  classSubjectId,
  day,
  db,
}: {
  classSubjectId: string;
  day: string;
  db: SchoolsDb;
}): Promise<string[]> {
  const last = await db.query.classSessions.findFirst({
    columns: { taughtItemIds: true },
    orderBy: (row) => [desc(row.day), desc(row.slot)],
    where: {
      classSubjectId,
      day: {
        gte: parseIsoDay(addIsoDays({ day, days: -JUST_TAUGHT_DAYS })),
        lte: parseIsoDay(day),
      },
      state: "taught",
      taughtItemIds: { ne: [] },
    },
  });

  return last?.taughtItemIds ?? [];
}
