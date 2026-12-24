import { type ChapterScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import "server-only";
import { listOf } from "@zoonk/db";
import { listFinishedLessonIds } from "../../catalog/_utils/finished-lessons";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { getLibraryChapter } from "../../library/chapters/get-library-chapter";

export async function buildChapterContextSnapshot({
  chapterId,
  learner,
}: {
  chapterId: string;
  learner: LearnerScope;
}): Promise<ChapterScopeContext | null> {
  const [chapter, finished] = await Promise.all([
    getLibraryChapter({ chapterId }),
    listFinishedLessonIds(learner),
  ]);

  if (!chapter) {
    return null;
  }

  return {
    chapter: {
      description: chapter.description,
      level: chapter.level,
      objectives: listOf(chapter.objectives),
      title: chapter.title,
    },
    course: chapter.homeCourse ? { title: chapter.homeCourse.title } : null,
    language: chapter.language,
    lessons: chapter.lessons.map((lesson) => ({
      canDo: lesson.canDo,
      description: lesson.description,
      finished: finished.has(lesson.id),
      title: lesson.title,
    })),
    scope: { kind: "chapter" },
    version: 1,
  };
}
