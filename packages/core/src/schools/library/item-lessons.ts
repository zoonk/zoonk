import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { type WrittenLesson, listWrittenLessons } from "../../library/lessons/list-written-lessons";
import { readSharedLibrary } from "../access/shared-library";

/** The lessons a reviewer said teach this item. */
export async function listItemLessons(itemId: string): Promise<WrittenLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const links = await readSharedLibrary((db) =>
    db.curriculumItemLesson.findMany({
      orderBy: { createdAt: "asc" },
      select: { lessonId: true },
      where: { checkedAt: { not: null }, itemId },
    }),
  );

  return listWrittenLessons(links.map(({ lessonId }) => lessonId));
}

/** The skills behind an item. */
export async function listItemSkills(itemId: string): Promise<string[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  const links = await readSharedLibrary((db) =>
    db.curriculumItemSkill.findMany({ select: { skillId: true }, where: { itemId } }),
  );

  return links.map(({ skillId }) => skillId);
}
