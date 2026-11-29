import { listChapterLessonMaps } from "@zoonk/core/mind-maps/list-chapter-lesson-maps";
import { type DeckSlide, type LessonMindMap } from "@zoonk/player/mind-maps/mind-map-deck";

/** The lesson maps of the chapter a deck opens on, so its first map is drawn with the page. */
export async function readOpeningLessons({
  deck,
  goalId,
  start,
}: {
  deck: readonly DeckSlide[];
  goalId: string;
  start: number;
}): Promise<Record<string, LessonMindMap[]>> {
  const opening = deck[start];

  if (opening?.kind !== "lesson") {
    return {};
  }

  const result = await listChapterLessonMaps({ chapterId: opening.chapterId, goalId });
  return result.status === "ready" ? { [opening.chapterId]: result.lessonMaps.lessons } : {};
}
