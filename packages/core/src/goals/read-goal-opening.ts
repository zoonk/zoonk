import "server-only";
import { type Goal, db } from "@zoonk/db";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { hasFinishedLesson } from "../lesson-player/_utils/lesson-runs";
import { getDefaultLessonMinutes } from "../library/lessons/lesson-minutes";
import { type OnboardingFirstLesson } from "../view-models/onboarding/onboarding-contract";
import { isOpeningStarted } from "./_utils/ready-opening";

function getOpeningStatus({
  finished,
  written,
  stopped,
}: {
  finished: boolean;
  written: boolean;
  stopped: boolean;
}): OnboardingFirstLesson["status"] {
  if (finished) {
    return "done";
  }

  if (written) {
    return "ready";
  }

  return stopped ? "stopped" : "writing";
}

/** Internal: authorize the goal first. */
export async function readGoalOpening(
  goal: Pick<Goal, "openingLessonId" | "openingStartedAt" | "organizationId" | "userId">,
): Promise<{ firstLesson: OnboardingFirstLesson | null; started: boolean }> {
  const { openingLessonId: lessonId, organizationId, userId } = goal;

  if (!lessonId) {
    return { firstLesson: null, started: false };
  }

  const [lesson, finished] = await Promise.all([
    db.query.lessons.findFirst({
      columns: {
        contentStatus: true,
        estimatedMinutes: true,
        id: true,
        identityKey: true,
        setAsideAt: true,
        targetLanguage: true,
        title: true,
      },
      where: { id: lessonId },
    }),
    hasFinishedLesson({ lessonId, organizationId, userId }),
  ]);

  if (!lesson) {
    return { firstLesson: null, started: false };
  }

  return {
    firstLesson: {
      id: lesson.id,
      minutes: getDefaultLessonMinutes(lesson),
      status: getOpeningStatus({
        finished,
        stopped: lesson.contentStatus === "failed" || lesson.setAsideAt !== null,
        written: lesson.contentStatus === "completed",
      }),
      title: await inLearnerScript(lesson.title, {
        fresh: true,
        language: lesson.targetLanguage,
        userId,
      }),
    },
    started: isOpeningStarted(goal) || finished,
  };
}
