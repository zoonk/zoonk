/** Prioritizes a lesson the learner started, then plan order, then page order; each must still be unfinished on this page. */
export function findUpNextLessonId({
  lessons,
  planLessonIds,
  activeLessonIds,
}: {
  /** The page's lessons, in its order. */
  lessons: readonly { done: boolean; lessonId: string }[];
  /** The plan's lessons not done, in its order. */
  planLessonIds: readonly string[];
  /** Lessons the learner started and hasn't finished, latest first. */
  activeLessonIds: readonly string[];
}): string | null {
  const open = new Set(lessons.flatMap((lesson) => (lesson.done ? [] : [lesson.lessonId])));

  return (
    activeLessonIds.find((lessonId) => open.has(lessonId)) ??
    planLessonIds.find((lessonId) => open.has(lessonId)) ??
    lessons.find((lesson) => !lesson.done)?.lessonId ??
    null
  );
}
