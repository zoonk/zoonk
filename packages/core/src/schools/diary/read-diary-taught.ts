import "server-only";
import { asc } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { listMeetings } from "../day/class-meets";
import { type ClassDays } from "../day/read-class";
import { toItemName } from "../library/shared-items";
import { type DiaryDocument } from "./diary-schema";
import { type DiaryRange } from "./read-diary-attendance";

type Taught = DiaryDocument["taught"][number] & { classSubjectId: string };

/**
 * What the diary says of each class from a day to another. A class with several grades has one line: what each
 * of them was taught, together. One that isn't finished says what it began.
 */
export async function readTaught({
  classSubjectIds,
  db,
  range: { from, until },
}: {
  classSubjectIds: readonly string[];
  db: SchoolsDb;
  range: DiaryRange;
}): Promise<{ credits: string[]; taught: Taught[] }> {
  const sessions = await db.query.classSessions.findMany({
    columns: {
      classSubjectId: true,
      day: true,
      itemIds: true,
      slot: true,
      state: true,
      taughtItemIds: true,
    },
    orderBy: (row) => [asc(row.day), asc(row.slot)],
    where: {
      classSubjectId: { in: [...classSubjectIds] },
      day: { gte: parseIsoDay(from), lte: parseIsoDay(until) },
      state: { ne: "planned" },
    },
  });

  const items = await db.query.curriculumItems.findMany({
    columns: { code: true, id: true, shortTitle: true, text: true },
    where: {
      id: {
        in: [
          ...new Set(
            sessions.flatMap(({ itemIds, taughtItemIds }) => [...itemIds, ...taughtItemIds]),
          ),
        ],
      },
    },
    with: { framework: { columns: { credit: true, source: true, textUse: true } } },
  });

  const named = new Map(items.map((item) => [item.id, toItemName(item)]));

  const byClass = Map.groupBy(
    sessions,
    ({ classSubjectId, day, slot }) => `${classSubjectId}:${toIsoDay(day)}:${slot}`,
  );

  const lines = [...byClass.values()].flatMap((rows) => {
    const [first] = rows;
    const taught = rows.filter(({ state }) => state === "taught");
    const ids = taught.flatMap(({ itemIds, taughtItemIds }) => [...itemIds, ...taughtItemIds]);

    return first
      ? [
          {
            classSubjectId: first.classSubjectId,
            day: toIsoDay(first.day),
            isSkipped: taught.length === 0,
            items: [...new Set(ids)].flatMap((id) => named.get(id) ?? []),
            slot: first.slot,
          },
        ]
      : [];
  });

  // Our own short title is ours, and so asks for nothing.
  const credits = items.flatMap(({ framework, shortTitle }) =>
    shortTitle === null && framework.textUse !== "ownWords" ? (framework.credit ?? []) : [],
  );

  return { credits: [...new Set(credits)], taught: lines };
}

/** The lines of a document, with an empty one for each class nobody wrote about, to be written by hand. */
export function toTaughtLines({
  classDays: { calendar, rules, subjects },
  classSubjectIds,
  due,
  range,
  taught,
}: {
  classDays: ClassDays;
  classSubjectIds: readonly string[];
  /** The days whose classes are over. */
  due: DiaryRange;
  range: DiaryRange;
  taught: readonly Taught[];
}): DiaryDocument["taught"] {
  const own = taught.filter(
    ({ classSubjectId, day }) =>
      classSubjectIds.includes(classSubjectId) && range.from <= day && day <= range.until,
  );

  if (own.length === 0) {
    return [];
  }

  const isAlone = classSubjectIds.length === 1;

  // A teacher with every subject has a day, and one subject by itself has classes.
  const isWritten = (day: string, slot: number) =>
    own.some((one) => one.day === day && (!isAlone || one.slot === slot));

  const empty = calendar
    .filter(
      ({ date }) =>
        range.from <= date && date <= range.until && due.from <= date && date <= due.until,
    )
    .flatMap(({ date }) => {
      const most = Math.max(
        0,
        ...subjects
          .filter(({ id }) => classSubjectIds.includes(id))
          .map(({ meets }) => listMeetings({ calendar, date, meets, rules }).length),
      );

      return Array.from({ length: isAlone ? most : Math.min(most, 1) }, (_, index) => index + 1)
        .filter((slot) => !isWritten(date, slot))
        .map((slot) => ({ classSubjectId: null, day: date, isSkipped: false, items: [], slot }));
    });

  return [...own, ...empty].toSorted((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot);
}
