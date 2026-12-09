import "server-only";
import { startOnce } from "@/workflows/_shared/run-token";
import { sessionPreparationWorkflow } from "@/workflows/sessions/session-preparation-workflow";
import { getRequestPlatform } from "@zoonk/core/analytics/request-platform";
import { askForLessons, endLessonsAsk } from "@zoonk/core/lookahead/lessons-ask";
import {
  getGoalPreparationAccess,
  getSessionPreparationAccess,
} from "@zoonk/core/lookahead/session-preparation";
import { safeAsync } from "@zoonk/utils/error";
import { start } from "workflow/api";

type SessionPreparationStart =
  | { preparationId: string | null; status: "started" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Guest responses leave the preparation run ID null. */
function toStarted({ guest, runId }: { guest: boolean; runId: string }): SessionPreparationStart {
  return { preparationId: guest ? null : runId, status: "started" };
}

/** A learner's explicit ask; their writes already owe their session's preparation as follow-ups. */
export async function startSessionPreparation({
  sessionId,
}: {
  sessionId: string;
}): Promise<SessionPreparationStart> {
  const [access, platform] = await Promise.all([
    getSessionPreparationAccess({ sessionId }),
    getRequestPlatform(),
  ]);

  if (access.status === "notFound" || access.status === "unauthorized") {
    return access;
  }

  const run = await start(sessionPreparationWorkflow, [
    { platform, sessionId, userId: access.userId },
  ]);

  return toStarted({ guest: access.status === "guest", runId: run.runId });
}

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
      `goal-preparation:${goalId}:${lessonsAskedAt}`,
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

/** "Prepare lessons": the day reads as getting them from the ask on, until the preparation ends it. */
export async function startGoalPreparation({
  goalId,
}: {
  goalId: string;
}): Promise<SessionPreparationStart> {
  const access = await getGoalPreparationAccess({ goalId });

  if (access.status === "notFound" || access.status === "unauthorized") {
    return access;
  }

  const lessonsAskedAt = await askForLessons({ goalId });
  const runId = await startAskedPreparation({ goalId, lessonsAskedAt, userId: access.userId });

  return toStarted({ guest: access.status === "guest", runId });
}
