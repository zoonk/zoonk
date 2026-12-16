import "server-only";
import { type Goal, prisma } from "@zoonk/db";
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

/** Internal: authorize the goal first. `started` is false for a lesson opened before the goal existed. */
export async function readGoalOpening(
  goal: Pick<Goal, "createdAt" | "openingLessonId" | "userId">,
): Promise<{ firstLesson: OnboardingFirstLesson | null; started: boolean }> {
  const { openingLessonId: lessonId, userId } = goal;

  if (!lessonId) {
    return { firstLesson: null, started: false };
  }

  const [lesson, finished, started] = await Promise.all([
    prisma.lesson.findUnique({
      select: {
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
    hasFinishedLesson({ lessonId, userId }),
    isOpeningStarted(prisma, goal),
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
      title: lesson.title,
    },
    started: started || finished,
  };
}
