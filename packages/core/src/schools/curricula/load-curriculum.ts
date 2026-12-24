import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { chunk } from "@zoonk/utils/chunk";
import { changeSharedLibrary, readSharedLibrary } from "../access/shared-library";
import { type Curriculum, type CurriculumItem } from "./curriculum";
import { toFrameworkRow, toItemRow } from "./curriculum-rows";

/** One insert a transaction, so the largest framework never holds one open for long. */
const ITEMS_A_WRITE = 1000;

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
    const saved = await db.curriculumFramework.findFirst({
      select: { id: true },
      where: { publisherId: framework.id, schoolId: SHARED_LIBRARY },
    });

    const { id } = saved
      ? await db.curriculumFramework.update({ data: row, select: { id: true }, where: saved })
      : await db.curriculumFramework.create({ data: row, select: { id: true } });

    return id;
  });
}

function listSaved(frameworkId: string): Promise<SavedItem[]> {
  return readSharedLibrary((db) =>
    db.curriculumItem.findMany({
      omit: { createdAt: true, schoolId: true, updatedAt: true },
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
  return db.$queryRaw`
    UPDATE curriculum_items AS item SET
      code = next.code, other_codes = next."otherCodes", covers = next.covers, text = next.text,
      short_title = next."shortTitle", kind = next.kind, parent_id = next."parentId",
      position = next.position, grade_keys = next."gradeKeys", subject_keys = next."subjectKeys",
      is_teachable = next."isTeachable", replaced_by = next."replacedBy", updated_at = now()
    FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS next(
      id uuid, code text, "otherCodes" text[], covers text[], text text, "shortTitle" text, kind text,
      "parentId" uuid, position int, "gradeKeys" text[], "subjectKeys" text[],
      "isTeachable" boolean, "replacedBy" text)
    WHERE item.id = next.id
    RETURNING item.id`;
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
 * nothing. A new release updates its texts in place, so a class's plans keep pointing at the same items, and
 * one that's gone names what replaced it or stops being offered.
 */
export async function loadCurriculum(curriculum: Curriculum): Promise<LoadedCurriculum> {
  const { framework, items } = curriculum;
  const frameworkId = await saveFramework(curriculum);
  const saved = await listSaved(frameworkId);
  const byPublisherId = new Map(saved.map((item) => [item.publisherId, item]));

  const ids = new Map(
    items.map(({ id }) => [id, byPublisherId.get(id)?.id ?? randomUUIDv7()] as const),
  );

  const next = items.map((item) => ({
    ...toItemRow({ frameworkId, ids, item, shortTitle: byPublisherId.get(item.id)?.shortTitle }),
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

  // Items name their parents, which come before them in a curriculum's own order.
  await inBatches(added, (db, batch) =>
    db.curriculumItem.createMany({ data: batch, skipDuplicates: true }),
  );

  await inBatches([...changed, ...replaced], updateItems);

  return {
    added: added.length,
    changed: changed.length,
    name: framework.name,
    place: framework.place,
    replaced: replaced.length,
    same: next.length - added.length - changed.length,
  };
}
