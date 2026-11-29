import "server-only";
import { isVisibleTo } from "../../library/_utils/library-visibility";
import { type ChapterLessonMap, getChapterLessonMaps } from "./chapter-lesson-maps";
import { type MindMapChapterFacts } from "./load-mind-map-chapters";

export type ScopeLessonMap = ChapterLessonMap & { chapterId: string };

export async function loadScopeLessonMaps({
  chapters,
  userId,
}: {
  chapters: readonly Pick<MindMapChapterFacts, "chapterId">[];
  userId: string;
}): Promise<Map<string, ScopeLessonMap[]>> {
  const maps = await getChapterLessonMaps(chapters.map((chapter) => chapter.chapterId));

  return new Map(
    chapters.map((chapter) => [
      chapter.chapterId,
      (maps.get(chapter.chapterId) ?? [])
        .filter((map) => isVisibleTo({ row: map, viewerId: userId }))
        .map((map) => ({ ...map, chapterId: chapter.chapterId })),
    ]),
  );
}

/**
 * A lesson two chapters share stays under the first, in course order, so the Lessons tab, its deck
 * and Saved list it once. `lessonMaps` keeps the chapters' order.
 */
export function listEachLessonOnce(
  lessonMaps: ReadonlyMap<string, ScopeLessonMap[]>,
): Map<string, ScopeLessonMap[]> {
  const placements = Map.groupBy([...lessonMaps.values()].flat(), (map) => map.lessonId);

  return new Map(
    [...lessonMaps].map(([chapterId, maps]) => [
      chapterId,
      maps.filter((map) => placements.get(map.lessonId)?.[0]?.chapterId === chapterId),
    ]),
  );
}
