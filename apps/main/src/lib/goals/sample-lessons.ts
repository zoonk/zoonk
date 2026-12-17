import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { listSampleLessons } from "@zoonk/core/catalog/sample-lessons";
import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";

/** The lessons anyone can try, in the page's language. */
export async function listPageSampleLessons(): Promise<SampleLesson[]> {
  return listSampleLessons({ language: await getAppLocale() });
}

type WaitingGoal = Pick<GoalPathView, "primaryCourseId" | "targetLanguage">;

/** The lessons to try while `goal` is set up: never from the course it's about. */
export async function listGoalSampleLessons({
  primaryCourseId,
  targetLanguage,
}: WaitingGoal): Promise<SampleLesson[]> {
  const lessons = await listPageSampleLessons();

  return lessons.filter(
    ({ course }) =>
      course.id !== primaryCourseId &&
      (course.targetLanguage === null || course.targetLanguage !== targetLanguage),
  );
}

/** The lessons to try while a goal's first lesson is written; none while any other one is. */
export async function listFirstLessonSampleLessons({
  goalId,
  lessonId,
}: {
  goalId: string | null;
  lessonId: string;
}): Promise<SampleLesson[]> {
  const result = goalId ? await getPathOnboarding({ goalId }) : null;

  return result?.status === "ready" && result.onboarding.firstLesson?.id === lessonId
    ? listGoalSampleLessons(result.onboarding.goal)
    : [];
}
