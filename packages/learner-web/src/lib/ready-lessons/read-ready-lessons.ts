import "server-only";
import {
  type ReadyLessonsPage,
  type ReadyLessonsQuery,
} from "@zoonk/core/catalog/ready-lesson-contract";
import { listReadyLessons } from "@zoonk/core/catalog/ready-lessons";
import { getAllowance } from "@zoonk/core/entitlements/get-allowance";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type OfferedLessons } from "@zoonk/learn/ready-lessons/ready-lessons-context";
import { getAppLocale } from "../../i18n/locale";

export const NO_READY_LESSONS: OfferedLessons = {
  allowance: null,
  firstPage: { lessons: [], nextCursor: null },
};

/** The same for everyone, so a prerendered page can show it; with a goal, the learner's own course is left out. */
export async function readReadyLessonsPage(
  only: Pick<ReadyLessonsQuery, "goalId" | "kind"> = {},
): Promise<ReadyLessonsPage> {
  const result = await listReadyLessons({ ...only, language: await getAppLocale() });

  return result.status === "ready"
    ? { lessons: result.lessons, nextCursor: result.nextCursor }
    : NO_READY_LESSONS.firstPage;
}

export async function readReadyLessons(goalId?: string): Promise<OfferedLessons> {
  const [firstPage, allowance] = await Promise.all([
    readReadyLessonsPage({ goalId }),
    getAllowance(),
  ]);

  return {
    allowance: allowance && {
      items: allowance.items.filter((item) => item.kind === "lessonStart"),
      tier: allowance.tier,
      unfinishedLesson: allowance.unfinishedLesson,
    },
    firstPage,
  };
}

/** Lesson 1 still being written offers the ready lessons; any other lesson's wait doesn't. */
export async function readFirstLessonReadyLessons({
  goalId,
  lessonId,
}: {
  goalId: string | null;
  lessonId: string;
}): Promise<OfferedLessons> {
  const result = goalId ? await getPathOnboarding({ goalId }) : null;

  return result?.status === "ready" && result.onboarding.firstLesson?.id === lessonId
    ? readReadyLessons(result.onboarding.goal.id)
    : NO_READY_LESSONS;
}
