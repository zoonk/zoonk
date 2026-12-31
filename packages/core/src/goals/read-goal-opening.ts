import "server-only";
import { type Goal, db } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { getRequestInstant } from "../learner/facts/request-instant";
import { hasFinishedLesson } from "../lesson-player/_utils/lesson-runs";
import { loadLessonCovers } from "../library/lessons/lesson-covers";
import { getDefaultLessonMinutes } from "../library/lessons/lesson-minutes";
import { isLessonUnasked, readGuestLessonAsk } from "../lookahead/lesson-ask";
import { readOutlineRun } from "../lookahead/outline-run";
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
  | "generationRunId"
  | "id"
  | "openingLessonId"
  | "openingStartedAt"
  | "organizationId"
  | "planRevealedAt"
  | "userId"
>;

/** An ask claims the lesson or is refused within seconds. */
const ASK_SETTLES_MS = MS_PER_MINUTE;

/**
 * Whether lesson 1 can still be asked for without the learner: by the goal's own run, which starts
 * right after the goal and writes an account's without a claim once it saves the plan, or by an ask
 * on its way.
 */
async function isStillPrepared({
  generationRunId: runId,
  id: goalId,
  userId,
}: OpenedGoal): Promise<boolean> {
  const [readiness, plan, now] = await Promise.all([
    readPlanReadiness({ goalId, userId }),
    db.query.plans.findFirst({ columns: { lessonsAskedAt: true }, where: { goalId } }),
    getRequestInstant(),
  ]);

  const lessonsAskedAt = plan?.lessonsAskedAt?.getTime() ?? null;
  const justAsked = lessonsAskedAt !== null && lessonsAskedAt > now.getTime() - ASK_SETTLES_MS;

  return (
    !runId ||
    !readiness?.ready ||
    justAsked ||
    readOutlineRun({ courseId: null, goalId, lessonsAskedAt, runId })
  );
}

/**
 * A pending lesson 1 that isn't coming. A guest's own ask says so at once. Anyone's can also be lost:
 * refused ahead to the account a guest logs in to, or by a day's budget that has passed since. Then
 * only the learner's own start asks again, so the plan leads to it once nothing prepares it anymore.
 */
async function isNobodyWriting(goal: OpenedGoal, lessonId: string): Promise<boolean> {
  const session = await getLearnerSession();

  if (!session || goal.planRevealedAt) {
    return false;
  }

  const { userId } = goal;
  const organizationId = session.site?.organizationId ?? goal.organizationId;

  const { hold, unasked } = session.user.isAnonymous
    ? await readGuestLessonAsk(userId, organizationId, lessonId, false)
    : { hold: null, unasked: await isLessonUnasked({ lessonId, userId }) };

  return unasked && (hold !== null || !(await isStillPrepared(goal)));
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

  const lost = lesson.contentStatus === "pending" && (await isNobodyWriting(goal, lessonId));

  return {
    firstLesson: {
      id: lesson.id,
      line: cover.line,
      minutes: getDefaultLessonMinutes(lesson),
      picture: cover.picture,
      status: getOpeningStatus({
        finished,
        stopped: lost || lesson.contentStatus === "failed" || lesson.setAsideAt !== null,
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
