import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { instrumentIdentityKey } from "./contract";
import { type InstrumentId } from "./play-contract";

/** A path starts from nothing, and every row of it is a beginner's. */
export const INSTRUMENT_LEVEL = "beginner" as const;

type SavedRow = { id: string; identityKey: string; promptVersion: string };

/** Creates the rows a language doesn't have yet in one statement and rewrites the ones it has. */
export async function saveRows<Item extends { key: string }>({
  create,
  find,
  instrument,
  items,
  rewrite,
}: {
  create: (missing: readonly Item[]) => Promise<readonly SavedRow[]>;
  find: (identityKeys: string[]) => Promise<readonly SavedRow[]>;
  instrument: InstrumentId;
  items: readonly Item[];
  rewrite: (row: SavedRow, item: Item) => Promise<unknown>;
}): Promise<(Item & { id: string; isNew: boolean })[]> {
  const keyOf = (item: Item) => instrumentIdentityKey({ instrument, key: item.key });
  const saved = await find(items.map((item) => keyOf(item)));
  const known = new Map(saved.map((row) => [row.identityKey, row]));

  for (const item of items) {
    const row = known.get(keyOf(item));

    if (row) {
      // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
      await rewrite(row, item);
    }
  }

  const missing = items.filter((item) => !known.has(keyOf(item)));
  const created = missing.length > 0 ? await create(missing) : [];
  const rows = new Map([...saved, ...created].map((row) => [row.identityKey, row.id]));

  return items.flatMap((item) => {
    const id = rows.get(keyOf(item));
    return id ? [{ ...item, id, isNew: !known.has(keyOf(item)) }] : [];
  });
}

/** A page keeps the slug it was first published with. */
export function withSlugs<Item extends { title: string }>(
  items: readonly Item[],
  taken: readonly string[],
) {
  const used = [...taken];

  return items.map((item) => {
    const slug = pickAvailableSlug({ base: toSlug(item.title) || "lesson", taken: used });
    used.push(slug);
    return { ...item, slug };
  });
}
