import "server-only";
import { DbNull, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { followUpSchema } from "../follow-ups/follow-up-contract";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { getSession } from "../users/get-session";
import { findOpenDayTarget } from "./_utils/open-day-target";
import { loadOpenedDayView } from "./_utils/open-day-view";
import { followOpenDayZone } from "./_utils/open-day-zone";
import { openPlannedDay } from "./_utils/open-planned-day";
import { openSessionBlock } from "./_utils/open-session-block";
import { type StudySessionRow } from "./_utils/study-session-access";
import { type OpenStudyDayInput, type OpenStudyDayResult } from "./open-day-contract";

async function oweDayRemedialGeneration(day: StudySessionRow): Promise<void> {
  const followUp = followUpSchema.safeParse(day.remedialGeneration).data;

  if (!followUp || (followUp.kind !== "writeSecondTake" && followUp.kind !== "writeLesson")) {
    return;
  }

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.studySession.updateMany({
      data: { remedialGeneration: DbNull },
      where: { id: day.id, remedialGeneration: { not: DbNull } },
    });

    if (count > 0) {
      await oweFollowUps({ db: tx, followUps: [followUp], keepExisting: true, userId: day.userId });
    }
  });
}

/** The explicit learner POST owns persistence; renders and prefetches only select in memory. */
export async function openStudyDay(
  input: OpenStudyDayInput & { expectedLessonId?: string; showsMapReview?: boolean },
  now = new Date(),
): Promise<OpenStudyDayResult> {
  return openDay(input, 0, now);
}

async function openDay(
  input: OpenStudyDayInput & { expectedLessonId?: string; showsMapReview?: boolean },
  attempt: number,
  now: Date,
): Promise<OpenStudyDayResult> {
  const actor = await getSession();

  if (!actor) {
    return { status: "unauthorized" };
  }

  const userId = actor.user.id;
  const goal = await prisma.goal.findFirst({ where: { id: input.goalId, userId } });

  if (!goal) {
    return { status: "notFound" };
  }

  if (goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const followed = await followOpenDayZone({ goal, timeZone: input.timeZone, userId });
  const currentGoal = followed.status === "ready" ? followed.goal : goal;

  if (currentGoal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const timeZone = getAnswerTimeZone({ goal: currentGoal, timeZone: input.timeZone });
  const localDate = getDateInTimeZone({ date: now, timeZone });

  const opened =
    followed.status === "retryable"
      ? { status: "stale" as const }
      : await openPlannedDay({
          goal: currentGoal,
          keepEmpty: input.keepEmpty,
          localDate,
          now,
          showsMapReview: input.showsMapReview,
          timeZone,
          userId,
        });

  if (opened.status === "stale" && attempt === 0) {
    return openDay(input, 1, now);
  }

  if (opened.status === "opened") {
    await oweDayRemedialGeneration(opened.session);
  }

  const session =
    opened.status === "opened"
      ? await loadOpenedDayView({
          initialDay: opened.initialDay,
          session: opened.session,
          showsMapReview: input.showsMapReview,
          timeZone,
          userId,
        })
      : null;

  const binding = { goalId: goal.id, localDate };

  if (opened.status !== "opened" || !session) {
    return opened.status === "preparing"
      ? { status: "preparing" }
      : { ...binding, status: opened.status === "empty" ? "empty" : "retryable" };
  }

  const { target, targetStatus } = findOpenDayTarget({
    session,
    shownDate: input.shownDate,
    showsMapReview: input.showsMapReview,
    target: input.target,
  });

  const openedTarget = target
    ? await openSessionBlock({
        block: target,
        expectedLessonId: input.expectedLessonId,
        goalId: session.goalId,
        sessionId: session.id,
        showsMapReview: input.showsMapReview,
        timeZone: input.timeZone,
        userId,
      })
    : { opening: null, status: "ready" as const };

  if (openedTarget.status !== "ready") {
    return { ...binding, status: "retryable" };
  }

  return {
    ...binding,
    ...openedTarget,
    created: opened.created,
    localDate: session.localDate,
    session,
    sessionId: session.id,
    status: "opened",
    target,
    targetStatus,
  };
}
