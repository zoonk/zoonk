import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { readSharedLibrary } from "../access/shared-library";
import { type ItemIndex, buildItemIndex } from "../curricula/find-items";
import { type Credit } from "./library-contract";
import { type SearchedItem } from "./list-own-items";
import { getTitleCredit } from "./shared-items";

/** A country's whole curriculum is a few megabytes, and a server rarely serves more than a few countries. */
const MOST_KEPT = 12;

type Index = ItemIndex<
  SearchedItem & { credit: Credit | null; hidesText: boolean; isExam: boolean }
>;

type Kept = { index: Promise<Index>; stamp: string };

/** Made once by each server and kept, since a curriculum never changes between two loads of it. */
const kept = new Map<string, Kept>();

async function readIndex(frameworkId: string): Promise<Index> {
  const rows = await readSharedLibrary((db) =>
    db.query.curriculumItems.findMany({
      orderBy: { position: "asc" },
      where: { frameworkId, schoolId: SHARED_LIBRARY },
      with: {
        framework: {
          columns: {
            credit: true,
            isExam: true,
            license: true,
            publisherId: true,
            source: true,
            textUse: true,
          },
        },
      },
    }),
  );

  return buildItemIndex(
    rows.map((row) => ({
      code: row.code,
      credit: getTitleCredit(row),
      curriculum: row.framework.publisherId,
      grades: row.gradeKeys,
      hidesText: row.framework.textUse === "ownWords",
      id: row.id,
      isExam: row.framework.isExam,
      otherCodes: row.otherCodes,
      parent: row.parentId,
      picture: row.picture,
      shortTitle: row.shortTitle,
      subjects: row.subjectKeys,
      // Nobody teaches from an exam's list, and teachers look for its codes all the same.
      teachable: row.isTeachable || (row.framework.isExam && row.code !== null),
      text: row.text,
    })),
  );
}

/** What a search of these official curricula needs, in the order they were named. */
export async function getSharedIndexes(publisherIds: readonly string[]): Promise<Index[]> {
  const frameworks = await readSharedLibrary((db) =>
    db.query.curriculumFrameworks.findMany({
      columns: { id: true, publisherId: true, updatedAt: true },
      where: { publisherId: { in: [...publisherIds] }, schoolId: SHARED_LIBRARY },
    }),
  );

  const indexes = publisherIds.flatMap((publisherId) => {
    const framework = frameworks.find((one) => one.publisherId === publisherId);

    if (!framework) {
      return [];
    }

    const stamp = framework.updatedAt.toISOString();
    const there = kept.get(framework.id);
    const entry = there?.stamp === stamp ? there : { index: readIndex(framework.id), stamp };

    // The newest at the end, so the one nobody asked for the longest goes first.
    kept.delete(framework.id);
    kept.set(framework.id, entry);

    // Whoever asked hears about it, and the next one tries again.
    void entry.index.then(undefined, () => kept.delete(framework.id));

    return [entry.index];
  });

  for (const id of [...kept.keys()].slice(0, Math.max(0, kept.size - MOST_KEPT))) {
    kept.delete(id);
  }

  return Promise.all(indexes);
}
