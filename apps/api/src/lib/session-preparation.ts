import "server-only";
import { startOnce } from "@/workflows/_shared/run-token";
import { getPreparationToken } from "@/workflows/courses/outline-tokens";
import { sessionPreparationWorkflow } from "@/workflows/sessions/session-preparation-workflow";
import { getRequestPlatform } from "@zoonk/core/analytics/request-platform";
import { endLessonsAsk } from "@zoonk/core/lookahead/lessons-ask";
import { safeAsync } from "@zoonk/utils/error";

/** Starts the preparation that ends an ask core already recorded for the learner it authorized. */
export async function startAskedPreparation({
  goalId,
  lessonsAskedAt,
  userId,
}: {
  goalId: string;
  lessonsAskedAt: number | null;
  userId: string;
}): Promise<string> {
  const platform = await getRequestPlatform();

  // A preparation that never starts can't end the ask, so the request does.
  const { data: runId, error } = await safeAsync(() =>
    startOnce(
      sessionPreparationWorkflow,
      [{ goalId, lessonsAskedAt, platform, userId }],
      getPreparationToken({ goalId, lessonsAskedAt }),
    ),
  );

  if (error) {
    if (lessonsAskedAt) {
      await endLessonsAsk({ askedAt: lessonsAskedAt, goalId, startedCourseIds: [] });
    }

    throw error;
  }

  return runId;
}
