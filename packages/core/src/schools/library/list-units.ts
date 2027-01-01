import "server-only";
import { type CurriculumTextUse, sql } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { toIdKey } from "../../library/_utils/shared-rows";
import { readSharedLibrary } from "../access/shared-library";
import { type ListedItem } from "./library-contract";
import { type SearchedItem } from "./list-own-items";
import { nameUnit } from "./name-unit";
import { readOwnItems } from "./teaching-tracks";

type Above = {
  id: string;
  parentId: string | null;
  shortTitle: string | null;
  text: string;
  textUse: CurriculumTextUse;
};

/** Farther up than any curriculum goes, so one that names itself as its parent still ends. */
const MOST_ABOVE = 12;

/** Everything over a topic, the nearest first. */
function listAbove<Item extends { id: string; parentId: string | null }>(
  items: ReadonlyMap<string, Item>,
  id: string,
): Item[] {
  const above: Item[] = [];
  let next = items.get(items.get(id)?.parentId ?? "");

  while (next && above.length < MOST_ABOVE) {
    above.push(next);
    next = items.get(next.parentId ?? "");
  }

  return above;
}

/** The unit each of these official topics sits in, by its id. Pass them in order, so one list asks once. */
async function listSharedUnits(itemIds: string[]): Promise<Record<string, string | null>> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  if (itemIds.length === 0) {
    return {};
  }

  const { rows } = await readSharedLibrary((db) =>
    db.execute<Above>(sql`
      WITH RECURSIVE above AS (
        SELECT id, parent_id, framework_id, short_title, text FROM curriculum_items
        WHERE id = ANY(${sql.param(itemIds)}::uuid[])
        UNION
        SELECT item.id, item.parent_id, item.framework_id, item.short_title, item.text
        FROM curriculum_items item JOIN above ON item.id = above.parent_id
      )
      SELECT above.id, above.parent_id AS "parentId", above.short_title AS "shortTitle", above.text,
        framework.text_use AS "textUse"
      FROM above JOIN curriculum_frameworks framework ON framework.id = above.framework_id`),
  );

  const items = new Map(rows.map((row) => [row.id, row]));

  return Object.fromEntries(
    itemIds.map((id) => [
      id,
      nameUnit(
        listAbove(items, id).flatMap(
          // A publisher's own words are read only where its license lets us show them.
          ({ shortTitle, text, textUse }) => shortTitle ?? (textUse === "ownWords" ? [] : text),
        ),
      ),
    ]),
  );
}

/** The same for a curriculum a school brought itself. */
function listOwnUnits(own: readonly SearchedItem[], itemIds: readonly string[]) {
  const items = new Map(own.map((item) => [item.id, { ...item, parentId: item.parent }]));

  return Object.fromEntries(
    itemIds.map((id) => [
      id,
      nameUnit(listAbove(items, id).map(({ shortTitle, text }) => shortTitle ?? text)),
    ]),
  );
}

/** A list of topics, in its order, under the units they sit in. */
export async function listUnitsOf({
  items,
  schoolId,
}: {
  items: readonly ListedItem[];
  schoolId: string;
}): Promise<{ items: ListedItem[]; name: string | null }[]> {
  const ids = items.map(({ id }) => id);
  const own = await readOwnItems(schoolId);

  const units = own.some(({ id }) => ids.includes(id))
    ? listOwnUnits(own, ids)
    : await listSharedUnits(toIdKey(ids));

  return [...Map.groupBy(items, ({ id }) => units[id] ?? null)].map(([name, inside]) => ({
    items: inside,
    name,
  }));
}
