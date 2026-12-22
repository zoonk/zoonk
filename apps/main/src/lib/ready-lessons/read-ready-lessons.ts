import "server-only";
import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { listReadyLessons } from "@zoonk/core/catalog/ready-lessons";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";

export const NO_READY_LESSONS: ReadyLessonsPage = { lessons: [], nextCursor: null };

/** The first page of lessons anyone can play now; with a goal, the learner's own course left out. */
export async function readReadyLessons(goalId?: string): Promise<ReadyLessonsPage> {
  const result = await listReadyLessons({ goalId, language: await getAppLocale() });

  return result.status === "ready"
    ? { lessons: result.lessons, nextCursor: result.nextCursor }
    : NO_READY_LESSONS;
}

/** Lesson 1 still being written offers the ready lessons; any other lesson's wait doesn't. */
export async function readFirstLessonReadyLessons({
  goalId,
  lessonId,
}: {
  goalId: string | null;
  lessonId: string;
}): Promise<ReadyLessonsPage> {
  const result = goalId ? await getPathOnboarding({ goalId }) : null;

  return result?.status === "ready" && result.onboarding.firstLesson?.id === lessonId
    ? readReadyLessons(result.onboarding.goal.id)
    : NO_READY_LESSONS;
}
