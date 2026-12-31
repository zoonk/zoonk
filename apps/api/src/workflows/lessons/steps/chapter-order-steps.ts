import {
  type LessonToWaitFor,
  findLessonBefore,
  findUnwrittenLessonAfter,
} from "@zoonk/core/library/language/chapter-lesson-order";

export async function findLessonBeforeStep(lessonId: string): Promise<LessonToWaitFor | null> {
  "use step";

  return findLessonBefore(lessonId);
}

export async function findUnwrittenLessonAfterStep(lessonId: string): Promise<string | null> {
  "use step";

  return findUnwrittenLessonAfter(lessonId);
}
