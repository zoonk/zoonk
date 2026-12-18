import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { type ReadyLesson } from "@zoonk/core/catalog/ready-lesson-contract";
import { listReadyLessons } from "@zoonk/core/catalog/ready-lessons";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";

/** The screens still show a short list; the ready-lessons sheet with search replaces it. */
const SHOWN = 3;

async function listShown(goalId?: string): Promise<ReadyLesson[]> {
  const result = await listReadyLessons({ goalId, language: await getAppLocale() });
  return result.status === "ready" ? result.lessons.slice(0, SHOWN) : [];
}

export function listPageSampleLessons(): Promise<ReadyLesson[]> {
  return listShown();
}

export function listGoalSampleLessons(goalId: string): Promise<ReadyLesson[]> {
  return listShown(goalId);
}

export async function listFirstLessonSampleLessons({
  goalId,
  lessonId,
}: {
  goalId: string | null;
  lessonId: string;
}): Promise<ReadyLesson[]> {
  const result = goalId ? await getPathOnboarding({ goalId }) : null;

  return result?.status === "ready" && result.onboarding.firstLesson?.id === lessonId
    ? listGoalSampleLessons(result.onboarding.goal.id)
    : [];
}
