import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { listGoalSampleLessons as listOwnGoalSampleLessons } from "@zoonk/core/catalog/goal-sample-lessons";
import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { listSampleLessons } from "@zoonk/core/catalog/sample-lessons";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";

export async function listPageSampleLessons(): Promise<SampleLesson[]> {
  return listSampleLessons({ language: await getAppLocale() });
}

export async function listGoalSampleLessons(goalId: string): Promise<SampleLesson[]> {
  const result = await listOwnGoalSampleLessons({ goalId, language: await getAppLocale() });
  return result.status === "ready" ? result.lessons : [];
}

export async function listFirstLessonSampleLessons({
  goalId,
  lessonId,
}: {
  goalId: string | null;
  lessonId: string;
}): Promise<SampleLesson[]> {
  const result = goalId ? await getPathOnboarding({ goalId }) : null;

  return result?.status === "ready" && result.onboarding.firstLesson?.id === lessonId
    ? listGoalSampleLessons(result.onboarding.goal.id)
    : [];
}
