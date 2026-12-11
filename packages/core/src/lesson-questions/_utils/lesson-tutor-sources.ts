import "server-only";
import { type LessonScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { loadLessonDocuments } from "../../library/lessons/_utils/lesson-sources";
import { type LibraryQuestionLesson } from "./question-access";

/**
 * Room for a few passages, so the tutor stays fast and its answer short: two guidelines' best pages,
 * since a journal's two-column page runs to 5,000 characters.
 */
const TUTOR_SOURCE_CHARACTERS = 10_000;

/**
 * The official passages the lesson was written from, best first (each linked text's best page
 * before any one's next), so the tutor states a law's or a guideline's rule as they do instead of
 * as it remembers.
 */
export async function loadTutorSources(
  lesson: LibraryQuestionLesson,
): Promise<Pick<LessonScopeContext, "sources">> {
  const { sources } = await loadLessonDocuments({
    chapterId: lesson.homeChapterId,
    courseId: lesson.homeChapter?.homeCourseId ?? null,
    lessonId: lesson.id,
    query: [lesson.title, lesson.description].filter(Boolean).join(" "),
  });

  let room = TUTOR_SOURCE_CHARACTERS;

  const picked = sources.flatMap(({ text, title }) => {
    if (text.length > room) {
      return [];
    }

    room -= text.length;
    return [{ text, title }];
  });

  return picked.length > 0 ? { sources: picked } : {};
}
