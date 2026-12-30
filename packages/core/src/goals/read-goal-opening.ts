import "server-only";
import { type Goal, db } from "@zoonk/db";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { hasFinishedLesson } from "../lesson-player/_utils/lesson-runs";
import { loadLessonCovers } from "../library/lessons/lesson-covers";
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

  const [lesson, covers, finished] = await Promise.all([
    db.query.lessons.findFirst({
      columns: {
        contentStatus: true,
        estimatedMinutes: true,
        id: true,
        identityKey: true,
        setAsideAt: true,
        targetLanguage: true,
      },
      where: { id: lessonId },
    }),
    loadLessonCovers({ lessonIds: [lessonId] }),
    hasFinishedLesson({ lessonId, organizationId, userId }),
  ]);

  const cover = covers.get(lessonId);

  if (!lesson || !cover) {
    return { firstLesson: null, started: false };
  }

  return {
    firstLesson: {
      id: lesson.id,
      line: cover.line,
      minutes: getDefaultLessonMinutes(lesson),
      picture: cover.picture,
      status: getOpeningStatus({
        finished,
        stopped: lesson.contentStatus === "failed" || lesson.setAsideAt !== null,
        written: lesson.contentStatus === "completed",
      }),
      title: await inLearnerScript(cover.title, {
        fresh: true,
        language: lesson.targetLanguage,
        userId,
      }),
    },
    started: isOpeningStarted(goal) || finished,
  };
}
