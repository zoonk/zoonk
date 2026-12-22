import "server-only";
import { isVisibleTo, loadRowsViewer } from "../../library/_utils/library-visibility";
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

  const viewer = await loadRowsViewer({ rows: [...maps.values()].flat(), viewerId: userId });

  return new Map(
    chapters.map((chapter) => [
      chapter.chapterId,
      (maps.get(chapter.chapterId) ?? [])
        .filter((map) => isVisibleTo({ row: map, viewer }))
        .map((map) => ({ ...map, chapterId: chapter.chapterId })),
    ]),
  );
}

export function listFirstLessonPlacements(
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
