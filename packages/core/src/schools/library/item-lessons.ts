import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import {
  type WrittenLesson,
  listWrittenLessons,
  sortByTeaching,
} from "../../library/lessons/list-written-lessons";
import { readSharedLibrary } from "../access/shared-library";

/** The lessons a reviewer said teach this item, in teaching order: each is ready in its own time. */
export async function listItemLessons(itemId: string): Promise<WrittenLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const links = await readSharedLibrary((db) =>
    db.query.curriculumItemLessons.findMany({
      columns: { lessonId: true },
      where: { checkedAt: { isNotNull: true }, itemId },
    }),
  );

  return listWrittenLessons(await sortByTeaching(links.map(({ lessonId }) => lessonId)));
}

/** The skills behind an item. */
export async function listItemSkills(itemId: string): Promise<string[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const links = await readSharedLibrary((db) =>
    db.query.curriculumItemSkills.findMany({ columns: { skillId: true }, where: { itemId } }),
  );

  return links.map(({ skillId }) => skillId);
}
