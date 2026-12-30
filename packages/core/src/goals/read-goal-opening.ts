import "server-only";
import { type Goal, db } from "@zoonk/db";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { hasFinishedLesson } from "../lesson-player/_utils/lesson-runs";
import { loadLessonCovers } from "../library/lessons/lesson-covers";
import { getDefaultLessonMinutes } from "../library/lessons/lesson-minutes";
import { readGuestLessonAsk } from "../lookahead/guest-lesson-ask";
import { readPlanReadiness } from "../plans/_utils/plan-readiness";
import { getLearnerSession } from "../users/get-session";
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

type OpenedGoal = Pick<
  Goal,
  "id" | "openingLessonId" | "openingStartedAt" | "organizationId" | "planRevealedAt" | "userId"
>;

/**
 * A guest's lesson 1 that nobody was let write. A refusal can pass by itself, as the day's budget
 * does, and then only the learner's own start asks again: the plan, once made, leads to it.
 */
async function isRefusedToGuest({
  goal,
  lessonId,
}: {
  goal: OpenedGoal;
  lessonId: string;
}): Promise<boolean> {
  const session = await getLearnerSession();

  if (!session?.user.isAnonymous || goal.planRevealedAt) {
    return false;
  }

  const { id: goalId, userId } = goal;
  const organizationId = session.site?.organizationId ?? goal.organizationId;
  const { hold, unasked } = await readGuestLessonAsk(userId, organizationId, lessonId, false);

  if (!unasked || hold) {
    return unasked;
  }

  const plan = await readPlanReadiness({ goalId, userId });
  return plan?.ready ?? false;
}

/** Internal: authorize the goal first. */
export async function readGoalOpening(
  goal: OpenedGoal,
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

  const refused =
    lesson.contentStatus === "pending" && (await isRefusedToGuest({ goal, lessonId }));

  return {
    firstLesson: {
      id: lesson.id,
      line: cover.line,
      minutes: getDefaultLessonMinutes(lesson),
      picture: cover.picture,
      status: getOpeningStatus({
        finished,
        stopped: refused || lesson.contentStatus === "failed" || lesson.setAsideAt !== null,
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
