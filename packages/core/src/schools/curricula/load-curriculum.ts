import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { chunk } from "@zoonk/utils/chunk";
import { normalizeString } from "@zoonk/utils/string";
import { changeSharedLibrary, readSharedLibrary } from "../access/shared-library";
import { type Curriculum, type CurriculumItem } from "./curriculum";
import { toFrameworkRow, toItemRow } from "./curriculum-rows";

/** One insert a transaction, so the largest framework never holds one open for long. */
const ITEMS_A_WRITE = 1000;
/** Between a publisher's id and our own, on a requirement that isn't asked anymore. */
const RETIRED = "~";

export type LoadedCurriculum = {
  added: number;
  changed: number;
  name: string;
  place: string | null;
  replaced: number;
  same: number;
};

type SavedItem = ReturnType<typeof toItemRow> & { id: string };
type LibraryDb = Parameters<Parameters<typeof changeSharedLibrary>[0]>[0];

async function saveFramework({ framework }: Curriculum): Promise<string> {
  const row = toFrameworkRow(framework);

  return changeSharedLibrary(async (db) => {
    const saved = await db.query.curriculumFrameworks.findFirst({
      columns: { id: true },
      where: { publisherId: framework.id, schoolId: SHARED_LIBRARY },
    });

    const { id } = saved
      ? foundRow(
          await db
            .update(tables.curriculumFrameworks)
            .set(row)
            .where(eq(tables.curriculumFrameworks.id, saved.id))
            .returning({ id: tables.curriculumFrameworks.id }),
        )
      : foundRow(
          await db
            .insert(tables.curriculumFrameworks)
            .values(row)
            .returning({ id: tables.curriculumFrameworks.id }),
        );

    return id;
  });
}

function listSaved(frameworkId: string): Promise<SavedItem[]> {
  return readSharedLibrary((db) =>
    db.query.curriculumItems.findMany({
      columns: { createdAt: false, schoolId: false, updatedAt: false },
      where: { frameworkId },
    }),
  );
}

function isSame(saved: SavedItem, next: SavedItem): boolean {
  const { id: _saved, ...before } = saved;
  const { id: _next, ...after } = next;
  const keys = Object.keys(after).toSorted();
  return JSON.stringify(before, keys) === JSON.stringify(after, keys);
}

const toWords = (text: string) => normalizeString(text).match(/[\p{L}\p{M}\p{N}\p{Sm}%°]+/gu) ?? [];

/** Other words ask for something else, however small. A comma, a capital or a space more asks for the same. */
function asksAnother(saved: SavedItem, next: Pick<CurriculumItem, "teachable" | "text">): boolean {
  const isAsked = saved.isTeachable || next.teachable;
  return isAsked && toWords(saved.text).join(" ") !== toWords(next.text).join(" ");
}

/** What takes the place of an item a new release dropped: the one with its code, for one of its grades. */
function findReplacement({
  items,
  saved,
}: {
  items: readonly CurriculumItem[];
  saved: SavedItem;
}): string | null {
  const alike = items.filter(({ code }) => code !== null && code === saved.code);

  return (
    alike.find(({ grades }) => grades.some((grade) => saved.gradeKeys.includes(grade)))?.id ?? null
  );
}

function updateItems(db: LibraryDb, rows: readonly SavedItem[]) {
  return db.execute(sql`
    UPDATE curriculum_items AS item SET
      publisher_id = next."publisherId", code = next.code, other_codes = next."otherCodes",
      covers = next.covers, text = next.text,
      short_title = next."shortTitle", picture = next.picture, kind = next.kind, parent_id = next."parentId",
      position = next.position, grade_keys = next."gradeKeys", subject_keys = next."subjectKeys",
      is_teachable = next."isTeachable", is_writing = next."isWriting", replaced_by = next."replacedBy", updated_at = now()
    FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS next(
      id uuid, "publisherId" text, code text, "otherCodes" text[], covers text[], text text,
      "shortTitle" text, picture text, kind text,
      "parentId" uuid, position int, "gradeKeys" text[], "subjectKeys" text[],
      "isTeachable" boolean, "isWriting" boolean, "replacedBy" text)
    WHERE item.id = next.id
    RETURNING item.id`);
}

/** Each batch is its own transaction, so a run that dies is picked up by running it again. */
async function inBatches(
  rows: readonly SavedItem[],
  write: (db: LibraryDb, batch: SavedItem[]) => Promise<unknown>,
): Promise<void> {
  await chunk(rows, ITEMS_A_WRITE).reduce(async (earlier, batch) => {
    await earlier;
    await changeSharedLibrary((db) => write(db, batch));
  }, Promise.resolve());
}

/**
 * Writes one official curriculum into the shared library. Running it again with the same file changes
 * nothing. A requirement whose words changed in a new release is another one, with nothing written for it yet.
 * The old one, like one that's gone, stops being offered, names what replaced it and stays as it was for every
 * plan, test and grade that has it.
 */
export async function loadCurriculum(curriculum: Curriculum): Promise<LoadedCurriculum> {
  const { framework, items } = curriculum;
  const frameworkId = await saveFramework(curriculum);
  const saved = await listSaved(frameworkId);
  const inFile = new Map(items.map((item) => [item.id, item]));

  const reworded = saved.filter((item) => {
    const now = inFile.get(item.publisherId);
    return now && asksAnother(item, now);
  });

  const isReworded = new Set(reworded.map(({ id }) => id));

  const byPublisherId = new Map(
    saved.flatMap((item) => (isReworded.has(item.id) ? [] : [[item.publisherId, item] as const])),
  );

  const ids = new Map(
    items.map(({ id }) => [id, byPublisherId.get(id)?.id ?? randomUUIDv7()] as const),
  );

  const next = items.map((item) => ({
    ...toItemRow({ frameworkId, ids, item, saved: byPublisherId.get(item.id) }),
    id: ids.get(item.id) ?? "",
  }));

  const added = next.filter(({ publisherId }) => !byPublisherId.has(publisherId));

  const changed = next.filter((item) => {
    const before = byPublisherId.get(item.publisherId);
    return before && !isSame(before, item);
  });

  const replaced = saved
    .filter(({ isTeachable, publisherId }) => isTeachable && !ids.has(publisherId))
    .map((item) => ({
      ...item,
      isTeachable: false,
      replacedBy: findReplacement({ items, saved: item }),
    }));

  // Each leaves its publisher's id to the one that took its place.
  await inBatches(
    reworded.map((item) => ({
      ...item,
      isTeachable: false,
      publisherId: `${item.publisherId}${RETIRED}${item.id}`,
      replacedBy: item.publisherId,
    })),
    updateItems,
  );

  // Items name their parents, which come before them in a curriculum's own order.
  await inBatches(added, (db, batch) =>
    db.insert(tables.curriculumItems).values(batch).onConflictDoNothing(),
  );

  await inBatches([...changed, ...replaced], updateItems);

  return {
    added: added.length,
    changed: changed.length,
    name: framework.name,
    place: framework.place,
    replaced: replaced.length + reworded.length,
    same: next.length - added.length - changed.length,
  };
}
